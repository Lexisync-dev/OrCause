import "reflect-metadata";
import { expect, test } from "bun:test";
import { randomBytes } from "node:crypto";
import { NestFactory } from "@nestjs/core";
import {
  dispatchDueWaits,
  LOCAL_WORKSPACE_ID,
  WorkflowRunApprovalEntity,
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

async function fixture(local = false) {
  const app = await NestFactory.create<Parameters<typeof configureHttp>[0]>(
    AppModule,
    { bodyParser: false, logger: false, abortOnError: false },
  );
  const write = random(),
    read = random(),
    token = random(),
    userId = crypto.randomUUID();
  configureHttp(
    app,
    local
      ? { production: false }
      : { production: true, read, write, approvers: [{ token, userId }] },
  );
  await app.listen(0, "127.0.0.1");
  const root = await app.getUrl();
  const db = app.get(DataSource);
  const runs = db.getRepository(WorkflowRunEntity);
  app.get(RunQueueService).dispatch = async () => {};
  app.get(RunQueueService).removeWaiting = async () => {};
  async function request(path: string, body?: unknown, key = write) {
    return fetch(`${root}/playground/${path}`, {
      method: body ? "POST" : "GET",
      headers: {
        "Content-Type": "application/json",
        ...(key ? { Authorization: `Bearer ${key}` } : {}),
      },
      body: JSON.stringify(body),
    });
  }
  async function api(path: string, body?: unknown, key = write) {
    const res = await request(path, body, key);
    expect(res.ok, `${path} ${res.status}`).toBe(true);
    const raw = await res.text();
    expect(raw.includes(token)).toBe(false);
    return JSON.parse(raw);
  }
  async function role(value: string) {
    await db.query(
      `INSERT INTO workspace_members(workspace_id,user_id,role) VALUES ($1,$2,$3)
       ON CONFLICT(workspace_id,user_id) DO UPDATE SET role=EXCLUDED.role`,
      [LOCAL_WORKSPACE_ID, userId, value],
    );
  }
  const deliver = (id: string) => executeLeased(runs, id, executors);
  async function publish() {
    const paths = ["approved", "rejected", "timeout"];
    const nodes = [
      { id: "start", kind: "manual", config: { json: '{"amount":42}' } },
      {
        id: "review",
        kind: "humanApproval",
        config: {
          amount: "10",
          unit: "minutes",
          prompt: "Release this order?",
        },
      },
      ...paths.map((id) => ({ id, kind: "output", config: {} })),
    ];
    const edges = [
      { source: "start", sourcePort: "out", target: "review" },
      ...paths.map((sourcePort) => ({
        source: "review",
        sourcePort,
        target: sourcePort,
      })),
    ];
    const draft = await api("workflows", {
      name: "Review order",
      nodes: nodes.map((n, i) => ({ ...n, x: 250 * i, y: 0, label: n.id })),
      edges,
    });
    await api(`workflows/${draft.id}/publish`, {
      revision: draft.revision,
    });
    return draft;
  }
  async function start(versionId: string) {
    const { runId } = await api(`versions/${versionId}/runs`, {});
    const suspended = await deliver(runId);
    expect(suspended).toMatchObject({
      status: "waiting",
      workerToken: null,
      waitNode: "review",
    });
    const { wait } = await api(`runs/${runId}`);
    expect(wait.approval).toMatchObject({
      prompt: "Release this order?",
      expiresAt: wait.resumeAt,
      outcome: null,
    });
    return {
      runId,
      approvalId: wait.approval.id,
      path: `runs/${runId}/approvals/${wait.approval.id}`,
    };
  }
  return {
    api,
    request,
    role,
    publish,
    start,
    db,
    deliver,
    runs,
    write,
    read,
    token,
    userId,
    close: () => app.close(),
  };
}

test("only a current reviewer may decide and the first answer survives worker takeover", async () => {
  const f = await fixture();
  try {
    const { db, api, request, userId, token, read, write } = f;
    const flow = await f.publish();
    const { runId, path } = await f.start(flow.versionId);
    const body = { decision: "approved", comment: "Checked" };
    const code = async (key: string, payload: unknown = body) =>
      (await request(path, payload, key)).status;
    expect(await code("")).toBe(401);
    for (const key of [read, write, token]) expect(await code(key)).toBe(403);
    expect((await api("approvals/access")).canDecide).toBe(false);
    await db.query(
      "INSERT INTO users(id,auth_issuer,auth_subject,display_name) VALUES($1,'test',$2,'Reviewer')",
      [userId, crypto.randomUUID()],
    );
    const [other] = await db.query(
      "INSERT INTO workspaces(name) VALUES('Other') RETURNING id",
    );
    await db.query("INSERT INTO workspace_members VALUES($1,$2,'owner')", [
      other.id,
      userId,
    ]);
    expect(await code(token)).toBe(403);
    await f.role("viewer");
    expect(await code(token)).toBe(403);
    await f.role("editor");
    expect((await api("approvals/access", undefined, token)).canDecide).toBe(
      true,
    );
    expect(
      (await request(`versions/${flow.versionId}/runs`, {}, token)).status,
    ).toBe(403);
    for (const invalid of [
      { ...body, decidedBy: "local" },
      { decision: "timeout" },
      { ...body, comment: "a".repeat(501) },
      { ...body, comment: "bad\0value" },
    ])
      expect(await code(token, invalid)).toBe(400);
    expect(
      (await request(path.replace(runId, crypto.randomUUID()), body, token))
        .status,
    ).toBe(404);
    const notice = async () =>
      (await api("notifications", undefined, token)).items.find(
        (row: { run: string }) => row.run === runId,
      );
    expect(await notice()).toMatchObject({
      severity: "warning",
      detail: "Approval required · review",
    });
    expect(JSON.stringify(await notice())).not.toContain("Release this order?");
    const detailPath = `workflows/${flow.id}/runs/${runId}`;
    const summary = await api(`workflows/${flow.id}/runs`, undefined, token);
    expect(summary.runs[0].wait.approval.prompt).toBe("Release this order?");
    const due: string[] = [];
    const scan = () =>
      dispatchDueWaits(db, async (id) => {
        due.push(id);
      });
    await scan();
    expect(due).not.toContain(runId);
    const result = await Promise.all([
      code(token),
      code(token, { decision: "rejected", comment: "Hold" }),
    ]);
    expect([...result].sort()).toEqual([200, 409]);
    const answer = result[0] === 200 ? "approved" : "rejected";
    expect(await notice()).toBeUndefined();
    const receipt = (await api(detailPath)).wait.approval.outcome;
    expect(receipt).toMatchObject({
      decision: answer,
      decidedBy: userId,
      comment: answer === "approved" ? "Checked" : "Hold",
    });
    expect(Date.parse(receipt.decidedAt)).toBeFinite();
    await scan();
    expect(due).toContain(runId);
    await expect(
      executeLeased(f.runs, runId, {
        ...executors,
        humanApproval: async (ctx) => {
          await f.runs.update(runId, { leaseUntil: new Date(0) });
          return executors.humanApproval(ctx);
        },
      }),
    ).rejects.toThrow("Worker no longer owns");
    const done = await f.deliver(runId);
    expect(done).toMatchObject({ status: "succeeded", recoveryCount: 1 });
    expect(done.output).toEqual({
      [answer]: { out: { input: { amount: 42 }, ...receipt } },
    });
    const details = await api(detailPath);
    expect(
      details.nodes.find((n: { id: string }) => n.id === "review").approval
        .outcome,
    ).toEqual(receipt);
    expect(await code(token)).toBe(409);
    await f.role("viewer");
    expect(await code(token)).toBe(403);
  } finally {
    await f.close();
  }
}, 30000);

test("local reviewers can reject and an expired review routes only to timeout", async () => {
  const f = await fixture(true);
  try {
    const flow = await f.publish();
    const first = await f.start(flow.versionId);
    await f.api(
      first.path,
      { decision: "rejected", comment: "  Missing reference  " },
      "",
    );
    const closed = await f.deliver(first.runId);
    expect(closed.output).toMatchObject({
      rejected: {
        out: {
          decision: "rejected",
          decidedBy: "local",
          comment: "Missing reference",
          input: { amount: 42 },
        },
      },
    });
    const next = await f.start(flow.versionId);
    expect(next.approvalId).not.toBe(first.approvalId);
    await f.db.query(
      `WITH late AS (
     UPDATE workflow_run_approvals SET expires_at=clock_timestamp()-interval '1 second'
     WHERE run_id=$1 RETURNING expires_at)
     UPDATE workflow_runs SET resume_at=late.expires_at FROM late WHERE id=$1`,
      [next.runId],
    );
    expect((await f.request(next.path, { decision: "approved" })).status).toBe(
      409,
    );
    const done = await f.deliver(next.runId);
    expect(done.output).toEqual({
      timeout: { out: { decision: "timeout", input: { amount: 42 } } },
    });
    expect((await f.api(`runs/${next.runId}`)).events).toEqual([
      "running",
      "waiting",
      "running",
      "succeeded",
    ]);
  } finally {
    await f.close();
  }
}, 20000);

test("a breakpoint precedes a review and cancellation closes outstanding decisions", async () => {
  const f = await fixture(true);
  try {
    const flow = await f.publish();
    const { runId } = await f.api(`versions/${flow.versionId}/debug`, {
      breakpoints: ["review"],
    });
    await f.deliver(runId);
    expect((await f.api(`runs/${runId}`)).wait.breakpoint).toBe(true);
    expect(
      await f.db.getRepository(WorkflowRunApprovalEntity).countBy({ runId }),
    ).toBe(0);
    await f.api(`runs/${runId}/continue`, { nodeKey: "review" });
    await f.deliver(runId);
    const { wait } = await f.api(`runs/${runId}`);
    const path = `runs/${runId}/approvals/${wait.approval.id}`;
    const decide = async () =>
      (await f.request(path, { decision: "approved" })).status;
    const [code] = await Promise.all([
      decide(),
      f.api(`workflows/${flow.id}/runs/${runId}/cancel`, {}),
    ]);
    expect([200, 409]).toContain(code);
    expect(await decide()).toBe(409);
    expect(await f.deliver(runId).catch(isDuplicateDelivery)).toBe(true);
    expect((await f.api(`runs/${runId}`)).status).toBe("cancelled");
  } finally {
    await f.close();
  }
}, 20000);
