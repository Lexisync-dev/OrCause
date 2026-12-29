import "reflect-metadata";
import { expect, test } from "bun:test";
import { NestFactory } from "@nestjs/core";
import type {
  PlaygroundVersion,
  SubWorkflowVersion,
} from "@workflow/contracts";
import {
  dispatchDueWaits,
  dispatchPendingChildren,
  WorkflowEntity,
  WorkflowRunEntity,
  WorkspaceEntity,
} from "@workflow/database";
import {
  executeLeased,
  executors,
  isDuplicateDelivery,
} from "@workflow/orchestrator";
import { DataSource } from "typeorm";
import { AppModule } from "../../apps/api/src/app.module";
import { configureHttp } from "../../apps/api/src/http.config";
import { RunQueueService } from "../../apps/api/src/infrastructure/queue/run-queue.service";
import { useTestDatabase } from "./fixtures/database";

useTestDatabase();

const trigger = {
  id: "start",
  kind: "manual",
  config: { json: '{"amount":42}' },
};
const end = { id: "receipt", kind: "output", config: {} };
const call = (versionId: string) => ({
  id: "invoke",
  kind: "subWorkflow",
  config: { versionId },
});
const mark = (value: string) => ({
  id: "tag",
  kind: "set",
  config: { field: "tag", value },
});
type Step = { id: string; kind: string; config: Record<string, string> };
function chain(...steps: Step[]) {
  const nodes = steps.map((n, i) => ({ ...n, x: 160 * i, y: 0, label: n.id }));
  return {
    name: "Example",
    nodes,
    edges: nodes.slice(1).map((n, i) => ({
      source: nodes[i].id,
      target: n.id,
      sourcePort: "out",
    })),
  };
}

async function fixture() {
  const app = await NestFactory.create<Parameters<typeof configureHttp>[0]>(
    AppModule,
    { bodyParser: false, logger: false, abortOnError: false },
  );
  configureHttp(app, { production: false });
  await app.listen(0, "127.0.0.1");
  const base = await app.getUrl();
  const db = app.get(DataSource);
  const runs = db.getRepository(WorkflowRunEntity);
  const queue = app.get(RunQueueService);
  queue.dispatch = async () => {};
  queue.removeWaiting = async () => {};
  async function api(
    path: string,
    body?: unknown,
    status = body ? 201 : 200,
    method = body ? "POST" : "GET",
  ) {
    const response = await fetch(`${base}/playground/${path}`, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    expect(response.status, `${method} ${path}`).toBe(status);
    return response.json();
  }
  const draft = async (
    graph: ReturnType<typeof chain>,
    current?: PlaygroundVersion,
  ): Promise<PlaygroundVersion> =>
    current
      ? api(
          `workflows/${current.id}`,
          { ...graph, revision: current.revision },
          200,
          "PUT",
        )
      : api("workflows", graph);
  const publish = (
    d: PlaygroundVersion,
    status = 201,
  ): Promise<PlaygroundVersion> =>
    api(`workflows/${d.id}/publish`, { revision: d.revision }, status);
  const create = async (...steps: Step[]) =>
    publish(await draft(chain(...steps)));
  const start = async (v: PlaygroundVersion): Promise<string> =>
    (await api(`versions/${v.versionId}/runs`, {})).runId;
  const cancel = (v: PlaygroundVersion, id: string) =>
    api(`workflows/${v.id}/runs/${id}/cancel`, {}, 200);
  const deliver = (id: string) => executeLeased(runs, id, executors);
  async function suspend(id: string) {
    const result = await deliver(id);
    expect(result).toMatchObject({
      status: "waiting",
      workerToken: null,
      leaseUntil: null,
      waitNode: "invoke",
      resumeAt: null,
    });
    if (!result.waitingForRunId) throw Error("Child not queued");
    return result.waitingForRunId;
  }
  return {
    app,
    db,
    runs,
    api,
    draft,
    publish,
    create,
    start,
    cancel,
    deliver,
    suspend,
  };
}

test("sub-workflow pins a version and resumes once from a durable child result", async () => {
  const {
    app,
    db,
    runs,
    api,
    draft,
    publish,
    create,
    start,
    deliver,
    suspend,
  } = await fixture();
  try {
    const child = await create(
      { ...trigger, config: { json: '{"amount":0}' } },
      mark("original"),
      end,
    );
    const graph = chain(trigger, call(child.versionId), end);
    await api(
      "execute",
      {
        nodes: graph.nodes.map(({ id, kind, config }) => ({
          id,
          kind,
          config,
        })),
        edges: graph.edges,
      },
      400,
    );
    expect(await runs.count()).toBe(0);
    const parent = await publish(await draft(graph));
    await publish(await draft(chain(trigger, mark("updated"), end), child));
    const id = await start(parent);
    const childId = await suspend(id);
    await expect(runs.update(id, { resumeAt: new Date() })).rejects.toThrow(
      "wait_target",
    );
    await expect(runs.update(id, { waitingForRunId: id })).rejects.toThrow(
      "child_wait_owner",
    );
    expect(await deliver(id).catch(isDuplicateDelivery)).toBe(true);
    const wait = { nodeKey: "invoke", childRunId: childId };
    expect((await api(`runs/${id}`)).wait).toEqual(wait);
    expect((await api(`workflows/${parent.id}/runs`)).runs[0].wait).toEqual(
      wait,
    );
    expect((await api(`runs/${childId}`)).parent).toEqual({
      runId: id,
      versionId: parent.versionId,
      nodeKey: "invoke",
    });
    expect(await runs.findOneByOrFail({ id: childId })).toMatchObject({
      input: { amount: 42 },
      versionId: child.versionId,
      status: "queued",
      parentRunId: id,
    });
    const due: string[] = [];
    const send = async (id: string) => {
      due.push(id);
    };
    await dispatchDueWaits(db, send);
    expect(due).toEqual([]);
    await expect(
      dispatchPendingChildren(db, async () => {
        throw Error("offline");
      }),
    ).rejects.toThrow("offline");
    await dispatchPendingChildren(db, send);
    expect(due).toEqual([childId]);
    const race = await Promise.allSettled([deliver(childId), deliver(childId)]);
    expect(race.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    await dispatchPendingChildren(db, send);
    await dispatchDueWaits(db, send);
    expect(due).toEqual([childId, id]);
    // Crash after resumption, before the parent's result-consuming attempt commits.
    await expect(
      executeLeased(runs, id, {
        ...executors,
        subWorkflow: async (ctx) => {
          await runs.update(id, { leaseUntil: new Date(0) });
          return executors.subWorkflow(ctx);
        },
      }),
    ).rejects.toThrow("Worker no longer owns");
    const done = await deliver(id);
    expect(done).toMatchObject({
      status: "succeeded",
      waitingForRunId: null,
      recoveryCount: 1,
      output: {
        receipt: { out: { receipt: { out: { amount: 42, tag: "original" } } } },
      },
    });
    expect(await runs.countBy({ parentRunId: id })).toBe(1);
    expect(await deliver(id).catch(isDuplicateDelivery)).toBe(true);
    const history = await api(`workflows/${parent.id}/runs/${id}`);
    expect(history.nodes[1].child).toEqual({
      workflowId: child.id,
      versionId: child.versionId,
      runId: childId,
      status: "succeeded",
    });
    expect((await api(`runs/${id}`)).events).toEqual([
      "running",
      "waiting",
      "running",
      "succeeded",
    ]);
    const again = await api(`workflows/${parent.id}/runs/${id}/rerun`, {
      input: { amount: 91 },
    });
    const next = await suspend(again.runId);
    expect(next).not.toBe(childId);
    expect(await runs.findOneByOrFail({ id: next })).toMatchObject({
      input: { amount: 91 },
      versionId: child.versionId,
    });
    await deliver(next);
    await deliver(again.runId);
  } finally {
    await app.close();
  }
}, 20000);

test("publication rejects invalid pins, other workspaces, cycles and excessive nesting", async () => {
  const { app, db, api, draft, publish, create } = await fixture();
  try {
    async function reject(versionId: string, existing?: PlaygroundVersion) {
      await publish(
        await draft(chain(trigger, call(versionId), end), existing),
        400,
      );
    }
    await reject("");
    await reject(crypto.randomUUID());
    const first = await draft(chain(trigger, end));
    await reject(first.versionId);
    const leaf = await publish(first);
    const calls = Array.from({ length: 33 }, (_, index) => ({
      ...call(leaf.versionId),
      id: `invoke${index}`,
    }));
    await publish(await draft(chain(trigger, ...calls, end)), 400);
    const second = await create(trigger, call(leaf.versionId), end);
    await reject(leaf.versionId, leaf);
    const latest = await api(`workflows/${leaf.id}`);
    await reject(second.versionId, latest);
    let nested = second;
    for (let i = 0; i < 3; i++)
      nested = await create(trigger, call(nested.versionId), end);
    await reject(nested.versionId);
    const scheduled = await create(
      {
        id: "clock",
        kind: "schedule",
        config: { cron: "0 9 * * *", timezone: "UTC" },
      },
      end,
    );
    await reject(scheduled.versionId);
    const other = await create(trigger, end);
    const space = await db.manager.save(WorkspaceEntity, { name: "Other" });
    await db.manager.update(WorkflowEntity, other.id, {
      workspaceId: space.id,
    });
    await reject(other.versionId);
    const options: SubWorkflowVersion[] = await api("sub-workflows");
    const ids = options.map((v) => v.versionId);
    expect(ids).toContain(leaf.versionId);
    expect(ids).not.toContain(scheduled.versionId);
    expect(ids).not.toContain(other.versionId);
  } finally {
    await app.close();
  }
}, 20000);

test("an inactive branch never starts a child", async () => {
  const { app, runs, create, draft, publish, start, deliver } = await fixture();
  try {
    const child = await create(trigger, end);
    const graph = chain(
      trigger,
      {
        id: "branch",
        kind: "condition",
        config: { field: "amount", operator: "gte", value: "100" },
      },
      call(child.versionId),
      end,
    );
    graph.edges[1].sourcePort = "yes";
    const parent = await publish(await draft(graph));
    const id = await start(parent);
    expect((await deliver(id)).status).toBe("succeeded");
    expect(await runs.countBy({ parentRunId: id })).toBe(0);
  } finally {
    await app.close();
  }
});

test("nested cancellation follows active calls, direct child cancellation fails the parent", async () => {
  const { app, runs, create, start, suspend, cancel, deliver } =
    await fixture();
  try {
    const leaf = await create(
      trigger,
      {
        id: "pause",
        kind: "wait",
        config: { mode: "duration", unit: "hours", amount: "1", until: "" },
      },
      end,
    );
    const child = await create(trigger, call(leaf.versionId), end);
    const parent = await create(trigger, call(child.versionId), end);
    const id = await start(parent);
    const middle = await suspend(id);
    const last = await suspend(middle);
    expect((await deliver(last)).status).toBe("waiting");
    await cancel(parent, id);
    for (const runId of [id, middle, last]) {
      expect(await runs.findOneByOrFail({ id: runId })).toMatchObject({
        status: "cancelled",
        waitingForRunId: null,
        resumeAt: null,
      });
      expect(await deliver(runId).catch(isDuplicateDelivery)).toBe(true);
    }
    const next = await start(parent);
    const childId = await suspend(next);
    await cancel(child, childId);
    expect((await deliver(next)).status).toBe("failed");

    const active = await start(parent);
    const running = await suspend(active);
    const entered = Promise.withResolvers<void>();
    const release = Promise.withResolvers<void>();
    const task = executeLeased(runs, running, {
      ...executors,
      manual: async (ctx) => {
        entered.resolve();
        await release.promise;
        return executors.manual(ctx);
      },
    });
    try {
      await Promise.race([entered.promise, task]);
      expect((await runs.findOneByOrFail({ id: running })).status).toBe(
        "running",
      );
      await cancel(parent, active);
    } finally {
      release.resolve();
      await task;
    }
    expect((await task).status).toBe("cancelled");
    expect(await runs.countBy({ parentRunId: running })).toBe(0);
  } finally {
    await app.close();
  }
}, 20000);

test("child failures respect parent routing without repeating side effects or copying child errors", async () => {
  const {
    app,
    db,
    api,
    draft,
    publish,
    create,
    start,
    suspend,
    deliver,
    runs,
  } = await fixture();
  try {
    const child = await create(trigger, {
      id: "stop",
      kind: "stopAndError",
      config: { code: "DECLINED", message: "Child stopped" },
    });
    const handler = await create(
      {
        id: "failure",
        kind: "errorTrigger",
        config: { sourceWorkflowId: child.id },
      },
      end,
    );
    await api(
      `workflows/${handler.id}/error-trigger`,
      {
        action: "activate",
        revision: handler.revision,
        activeVersionId: null,
      },
      200,
    );
    const graph = chain(
      trigger,
      {
        ...call(child.versionId),
        config: { versionId: child.versionId, onError: "route" },
      },
      end,
    );
    graph.edges[1].sourcePort = "error";
    const parent = await publish(await draft(graph));
    const dependency = async () =>
      (await api("dependencies")).find(
        (row: { workflowId: string; node: string }) =>
          row.workflowId === parent.id && row.node === "invoke",
      );
    expect(await dependency()).toMatchObject({
      sourceId: child.id,
      broken: false,
    });
    const id = await start(parent);
    const childId = await suspend(id);
    expect((await deliver(childId)).status).toBe("failed");
    expect(await runs.countBy({ errorOf: childId })).toBe(0);
    const result = await deliver(id);
    expect(result.status).toBe("succeeded");
    expect(result.output?.receipt.out).toMatchObject({
      error: { code: "NODE_FAILED", nodeKey: "invoke" },
    });
    expect(JSON.stringify(await api(`runs/${id}`))).not.toContain(
      "Child stopped",
    );
    await db.manager.update(WorkflowEntity, child.id, {
      archivedAt: new Date(),
    });
    expect(await dependency()).toMatchObject({ broken: true });
    const next = await start(parent);
    expect((await deliver(next)).status).toBe("succeeded");
    expect(await runs.countBy({ parentRunId: next })).toBe(0);
  } finally {
    await app.close();
  }
}, 20000);
