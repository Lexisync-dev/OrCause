import "reflect-metadata";
import { expect, test } from "bun:test";
import { randomBytes } from "node:crypto";
import { NestFactory } from "@nestjs/core";
import {
  dispatchDueWaits,
  WorkflowRunCallbackEntity,
  WorkflowRunEntity,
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
const random = () => randomBytes(32).toString("hex");

async function fixture() {
  const original = process.env.WORKFLOW_CREDENTIAL_KEYS;
  process.env.WORKFLOW_CREDENTIAL_KEYS = `test:${random()}`;
  const secret = random(),
    write = random();
  const app = await NestFactory.create<Parameters<typeof configureHttp>[0]>(
    AppModule,
    { bodyParser: false, logger: false, abortOnError: false },
  );
  configureHttp(app, { production: true, write, read: random() });
  await app.listen(0, "127.0.0.1");
  const root = await app.getUrl();
  const db = app.get(DataSource);
  const runs = db.getRepository(WorkflowRunEntity);
  const callbacks = db.getRepository(WorkflowRunCallbackEntity);
  app.get(RunQueueService).dispatch = async () => {};
  app.get(RunQueueService).removeWaiting = async () => {};
  async function api(
    path: string,
    body?: unknown,
    expected = body ? 201 : 200,
  ) {
    const res = await fetch(`${root}/playground/${path}`, {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: `Bearer ${write}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
    expect(res.status, path).toBe(expected);
    const text = await res.text();
    expect(text.includes(secret)).toBe(false);
    return JSON.parse(text);
  }
  const { id: credentialId } = await api("credentials", {
    kind: "webhook",
    name: "Callback",
    secret,
  });
  const reply = async (
    url: string,
    body: unknown,
    auth = secret,
    type = "application/json",
    method = "POST",
  ) => {
    const response = await fetch(root + new URL(url, root).pathname, {
      method,
      headers: { "X-Webhook-Secret": auth, "Content-Type": type },
      body: JSON.stringify(body),
    });
    const text = await response.text();
    expect(text.includes(secret)).toBe(false);
    if (response.status === 202)
      expect(JSON.parse(text)).toEqual({ accepted: true });
    return response.status;
  };
  async function publish(
    onTimeout = "fail",
    credential = credentialId,
    expected = 201,
  ) {
    const config = {
      amount: "5",
      unit: "minutes",
      credentialId: credential,
      onTimeout,
    };
    const nodes = [
      { id: "start", kind: "manual", config: { json: '{"total":31}' } },
      { id: "await", kind: "waitForWebhook", config },
      { id: "receipt", kind: "output", config: {} },
    ];
    const edges = [
      { source: "start", target: "await", sourcePort: "out" },
      { source: "await", target: "receipt", sourcePort: "out" },
    ];
    if (onTimeout === "route") {
      nodes.push({ id: "late", kind: "output", config: {} });
      edges.push({ source: "await", target: "late", sourcePort: "timeout" });
    }
    const draft = await api("workflows", {
      name: "Await reply",
      nodes: nodes.map((n, i) => ({ ...n, label: n.id, x: i * 250, y: 0 })),
      edges,
    });
    await api(
      `workflows/${draft.id}/publish`,
      { revision: draft.revision },
      expected,
    );
    return { ...draft, graph: { nodes, edges } };
  }
  const deliver = (id: string) => executeLeased(runs, id, executors);
  const status = (id: string) => api(`runs/${id}`);
  async function suspend(versionId: string) {
    const { runId } = await api(`versions/${versionId}/runs`, {});
    const result = await deliver(runId);
    expect(result).toMatchObject({
      status: "waiting",
      workerToken: null,
      leaseUntil: null,
      waitNode: "await",
    });
    const { wait } = await status(runId);
    expect(wait.callback.url).toMatch(/\/webhooks\/resume\/[a-f0-9-]{36}$/);
    expect(wait.callback.expiresAt).toBe(wait.resumeAt);
    return { runId, url: wait.callback.url };
  }
  async function close() {
    await app.close();
    if (original === undefined) delete process.env.WORKFLOW_CREDENTIAL_KEYS;
    else process.env.WORKFLOW_CREDENTIAL_KEYS = original;
  }
  return {
    db,
    runs,
    callbacks,
    api,
    reply,
    publish,
    deliver,
    status,
    suspend,
    close,
    secret,
    credentialId,
  };
}

test("authenticated callback resumes once and survives duplicate delivery and lease loss", async () => {
  const {
    db,
    runs,
    callbacks,
    api,
    reply,
    publish,
    deliver,
    status,
    suspend,
    close,
    secret,
    credentialId,
  } = await fixture();
  try {
    await publish("fail", crypto.randomUUID(), 400);
    const workflow = await publish();
    await api("execute", workflow.graph, 400);
    const { runId, url } = await suspend(workflow.versionId);
    const path = `workflows/${workflow.id}/runs`;
    expect((await api(path)).runs[0].wait.callback.url).toBe(url);
    expect((await api(`${path}/${runId}`)).wait.callback.url).toBe(url);
    expect(await deliver(runId).catch(isDuplicateDelivery)).toBe(true);
    expect(await reply(url, {}, random())).toBe(401);
    expect(await reply(url, {}, "")).toBe(401);
    expect(await reply(url, undefined, secret, "application/json", "GET")).toBe(
      405,
    );
    expect(await reply(url, {}, secret, "text/plain")).toBe(415);
    expect(await reply(url, [])).toBe(400);
    expect(await reply(url, { echo: secret })).toBe(400);
    expect(await reply(url, { message: "a".repeat(66000) })).toBe(413);
    const due: string[] = [];
    const send = async (id: string) => {
      due.push(id);
    };
    await dispatchDueWaits(db, send);
    expect(due).toEqual([]);
    const responses = await Promise.all([
      reply(url, { decision: "A" }),
      reply(url, { decision: "B" }),
    ]);
    expect([...responses].sort()).toEqual([202, 410]);
    const decision = responses[0] === 202 ? "A" : "B";
    expect((await status(runId)).wait.callback.receivedAt).toBeTruthy();
    await dispatchDueWaits(db, send);
    expect(due).toEqual([runId]);
    await expect(
      executeLeased(runs, runId, {
        ...executors,
        waitForWebhook: async (ctx) => {
          await runs.update(runId, { leaseUntil: new Date(0) });
          return executors.waitForWebhook(ctx);
        },
      }),
    ).rejects.toThrow("Worker no longer owns");
    expect(await deliver(runId)).toMatchObject({
      status: "succeeded",
      recoveryCount: 1,
      output: {
        receipt: { out: { input: { total: 31 }, body: { decision } } },
      },
    });
    expect(await callbacks.countBy({ runId })).toBe(1);
    expect((await status(runId)).events).toEqual([
      "running",
      "waiting",
      "running",
      "succeeded",
    ]);
    expect(await reply(url, {})).toBe(410);
    const next = await suspend(workflow.versionId);
    expect(next.url).not.toEqual(url);
    await api(`credentials/${credentialId}/revoke`, { revision: 1 }, 200);
    expect(await reply(next.url, {})).toBe(401);
    expect((await status(next.runId)).status).toBe("waiting");
  } finally {
    await close();
  }
}, 30000);

test("expiry rejects late callbacks before delivery, supports routed timeout and fails by default", async () => {
  const { db, reply, publish, deliver, suspend, close } = await fixture();
  try {
    for (const policy of ["fail", "route"]) {
      const workflow = await publish(policy);
      const { runId, url } = await suspend(workflow.versionId);
      await db.query(
        `WITH expired AS (
        UPDATE workflow_run_callbacks SET expires_at=clock_timestamp()-interval '1 second'
        WHERE run_id=$1 RETURNING expires_at)
        UPDATE workflow_runs SET resume_at=expired.expires_at FROM expired WHERE id=$1`,
        [runId],
      );
      expect(await reply(url, {})).toBe(410);
      const done = await deliver(runId);
      if (policy === "fail") {
        expect(done.status).toBe("failed");
        expect(done.errorMessage).toContain("WEBHOOK_TIMEOUT");
      } else {
        expect(done.status).toBe("succeeded");
        expect(done.output).toEqual({
          late: { out: { input: { total: 31 }, timedOut: true } },
        });
      }
    }
  } finally {
    await close();
  }
}, 20000);

test("debugger holds are distinct from callbacks and cancellation cannot be undone by a late request", async () => {
  const { api, reply, publish, callbacks, deliver, status, suspend, close } =
    await fixture();
  try {
    const workflow = await publish();
    const { runId } = await api(`versions/${workflow.versionId}/debug`, {
      breakpoints: ["await"],
    });
    await deliver(runId);
    expect((await status(runId)).wait.breakpoint).toBe(true);
    expect(await callbacks.countBy({ runId })).toBe(0);
    await api(`runs/${runId}/continue`, { nodeKey: "await" }, 200);
    await deliver(runId);
    const { url } = (await status(runId)).wait.callback;
    const cancel = (id: string) =>
      api(`workflows/${workflow.id}/runs/${id}/cancel`, {}, 200);
    await cancel(runId);
    expect(await reply(url, {})).toBe(410);
    expect(await deliver(runId).catch(isDuplicateDelivery)).toBe(true);
    const next = await suspend(workflow.versionId);
    const [code] = await Promise.all([reply(next.url, {}), cancel(next.runId)]);
    expect([202, 410]).toContain(code);
    expect((await status(next.runId)).status).toBe("cancelled");
    expect(await reply(next.url, {})).toBe(410);
    expect(await deliver(next.runId).catch(isDuplicateDelivery)).toBe(true);
  } finally {
    await close();
  }
}, 20000);

test("successive waits use independent URLs and an inactive branch does not register", async () => {
  const {
    api,
    reply,
    callbacks,
    deliver,
    status,
    suspend,
    close,
    credentialId,
  } = await fixture();
  try {
    const config = {
      amount: "1",
      unit: "hours",
      onTimeout: "fail",
      credentialId,
    };
    const nodes = [
      { id: "start", kind: "manual", config: { json: '{"total":31}' } },
      {
        id: "check",
        kind: "condition",
        config: { field: "total", operator: "gte", value: "20" },
      },
      { id: "skip", kind: "waitForWebhook", config },
      { id: "await", kind: "waitForWebhook", config },
      { id: "confirm", kind: "waitForWebhook", config },
    ];
    const draft = await api("workflows", {
      name: "Two callbacks",
      nodes: nodes.map((n, i) => ({ ...n, label: n.id, x: i * 250, y: 0 })),
      edges: [
        { source: "start", target: "check", sourcePort: "out" },
        { source: "check", target: "await", sourcePort: "yes" },
        { source: "check", target: "skip", sourcePort: "no" },
        { source: "await", target: "confirm", sourcePort: "out" },
      ],
    });
    await api(`workflows/${draft.id}/publish`, { revision: draft.revision });
    const { runId, url } = await suspend(draft.versionId);
    expect(await reply(url, { step: 1 })).toBe(202);
    expect((await deliver(runId)).status).toBe("waiting");
    const { wait } = await status(runId);
    expect(wait.nodeKey).toBe("confirm");
    expect(wait.callback.url).not.toBe(url);
    expect(await reply(url, { step: 99 })).toBe(410);
    expect(await reply(wait.callback.url, { step: 2 })).toBe(202);
    const result = await deliver(runId);
    expect(result.output).toEqual({
      confirm: {
        out: {
          input: { input: { total: 31 }, body: { step: 1 } },
          body: { step: 2 },
        },
      },
    });
    expect(await callbacks.countBy({ runId })).toBe(2);
  } finally {
    await close();
  }
}, 20000);
