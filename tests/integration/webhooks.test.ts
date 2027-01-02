import "reflect-metadata";
import { expect, test } from "bun:test";
import { createHmac, randomBytes } from "node:crypto";
import { NestFactory } from "@nestjs/core";
import {
  IntegrationEventEntity,
  TriggerSubscriptionEntity,
  WorkflowRunEntity,
  WorkflowTriggerEventEntity,
} from "@workflow/database";
import { executeLeased, executors } from "@workflow/orchestrator";
import {
  IntegrationTriggers,
  TriggerRegistry,
  Webhooks,
} from "@workflow/triggers";
import { DataSource } from "typeorm";
import { AppModule } from "../../apps/api/src/app.module";
import { configureHttp } from "../../apps/api/src/http.config";
import { RunQueueService } from "../../apps/api/src/infrastructure/queue/run-queue.service";
import { GithubHooksService } from "../../apps/api/src/modules/webhooks/github-hooks.service";
import { schedulerTriggers } from "../../apps/api/src/modules/webhooks/integration-poll.provider";
import { useTestDatabase } from "./fixtures/database";

useTestDatabase();
const random = () => randomBytes(32).toString("hex");

function client(root: string, secret: string, write: string) {
  async function request(
    path: string,
    status: number,
    body?: unknown,
    headers: Record<string, string> = {},
    method = body === undefined ? "GET" : "POST",
  ) {
    const response = await fetch(new URL(path, root), {
      method,
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
    });
    const text = await response.text();
    expect(text.includes(secret)).toBe(false);
    if (response.status !== status)
      throw Error(
        `${method} ${path.split("/")[1]} returned ${response.status}, expected ${status}`,
      );
    return JSON.parse(text);
  }
  const api = (path: string, status: number, body?: unknown, token = write) =>
    request(`/playground/${path}`, status, body, {
      Authorization: `Bearer ${token}`,
    });
  return { request, api };
}

test("webhook lifecycle, authenticated sample, pinned delivery, dedup and replay", async () => {
  const original = process.env.WORKFLOW_CREDENTIAL_KEYS;
  process.env.WORKFLOW_CREDENTIAL_KEYS = `test:${random()}`;
  const secret = random(),
    write = random(),
    read = random();
  const app = await NestFactory.create<Parameters<typeof configureHttp>[0]>(
    AppModule,
    { bodyParser: false, logger: false, abortOnError: false },
  );
  try {
    configureHttp(app, { production: true, write, read });
    await app.listen(0, "127.0.0.1");
    const root = await app.getUrl();
    const db = app.get(DataSource);
    const runs = db.getRepository(WorkflowRunEntity);
    let offline = false;
    app.get(RunQueueService).dispatch = async () => {
      if (offline) throw new Error("offline");
    };
    const { request, api } = client(root, secret, write);
    const { id: credentialId } = await api("credentials", 201, {
      kind: "webhook",
      name: "Test",
      secret,
    });
    const graph = {
      nodes: [
        {
          id: "hook",
          label: "Hook",
          x: 0,
          y: 0,
          kind: "webhook",
          config: { method: "POST", credentialId },
        },
        {
          id: "receipt",
          label: "Receipt",
          x: 300,
          y: 0,
          kind: "output",
          config: {},
        },
      ],
      edges: [{ source: "hook", target: "receipt", sourcePort: "out" }],
      name: "Webhook",
    };
    const { id, revision, versionId } = await api("workflows", 201, graph);
    const path = `workflows/${id}/webhook`;
    const change = (
      action: string,
      rev: number,
      activeVersionId: string | null = null,
      status = 200,
    ) => api(path, status, { action, revision: rev, activeVersionId });
    await request(`/playground/${path}`, 401);
    await api(
      path,
      403,
      { action: "listen", revision, activeVersionId: null },
      read,
    );
    await change("activate", revision, null, 409);
    const old = await change("listen", revision);
    await db.query(
      "UPDATE workflow_triggers SET expires_at=now()-interval '1 second' WHERE workflow_id=$1",
      [id],
    );
    expect((await api(path, 200)).testUrl).toBeNull();
    const expired = new URL(old.testUrl, root).pathname;
    await request(expired, 404, {}, { "x-webhook-secret": secret });
    const listener = await change("listen", revision);
    const route = (url: string) => new URL(url, root).pathname;
    const testUrl = route(listener.testUrl);
    const body = { order: 42 };
    const headers = {
      "x-webhook-secret": secret,
      "x-event-id": "order-1",
      "x-request-id": "fixture",
      Authorization: "Bearer ignored",
      Cookie: "a=b",
    };
    await request(testUrl, 401, body, { "x-webhook-secret": write });
    await request(`${testUrl}?source=shop`, 202, body, headers);
    await request(testUrl, 404, body, headers);
    const captured = (await api(path, 200)).sample;
    expect(captured).toEqual({
      method: "POST",
      eventId: "order-1",
      headers: {
        "content-type": "application/json",
        "x-request-id": "fixture",
      },
      query: { source: "shop" },
      body,
    });
    expect(await runs.count()).toBe(0);
    expect((await change("stop", revision)).sample).toBeNull();
    const pub = await api(`workflows/${id}/publish`, 201, { revision });
    await api(`versions/${versionId}/runs`, 409, {});
    await request(route(listener.liveUrl), 404, body, headers);
    const live = await change("activate", pub.revision);
    expect(live.activeVersionId).toBe(versionId);
    const url = route(live.liveUrl);
    await request(url, 401, body);
    await request(url, 400, body, { "x-webhook-secret": secret });
    await request(url, 404, undefined, headers);
    await request(url, 413, { data: "x".repeat(66000) }, headers);
    const delivery = () => request(`${url}?source=shop`, 202, body, headers);
    const [a, b] = await Promise.all([delivery(), delivery()]);
    expect(a.runId).toBe(b.runId);
    expect(a.duplicate).not.toBe(b.duplicate);
    expect(await runs.count()).toBe(1);
    expect(
      (
        await request(`${url}?source=shop`, 202, body, {
          ...headers,
          "x-request-id": "retry",
        })
      ).runId,
    ).toBe(a.runId);
    await change("deactivate", pub.revision, null, 409);
    await request(url, 409, { order: 45 }, headers);
    const result = await executeLeased(runs, a.runId, executors);
    expect(result.status).toBe("succeeded");
    expect(result.output?.receipt.out).toEqual(captured);
    const history = await api(`workflows/${id}/runs/${a.runId}`, 200);
    expect(history.nodes[0].inputs[0].value).toEqual(captured);
    const rerun = await api(`workflows/${id}/runs/${a.runId}/rerun`, 201, {});
    expect(
      (await executeLeased(runs, rerun.runId, executors)).output?.receipt.out,
    ).toEqual(captured);
    const draft = await request(
      `/playground/workflows/${id}`,
      200,
      {
        ...graph,
        revision: pub.revision,
        nodes: [
          { ...graph.nodes[0], config: { method: "GET", credentialId } },
          graph.nodes[1],
        ],
      },
      { Authorization: `Bearer ${write}` },
      "PUT",
    );
    const pub2 = await api(`workflows/${id}/publish`, 201, {
      revision: draft.revision,
    });
    offline = true;
    const next = { ...headers, "x-event-id": "order-2" };
    await request(url, 503, body, next);
    offline = false;
    const redelivered = await request(url, 202, body, next);
    expect(redelivered.duplicate).toBe(true);
    expect(
      (await runs.findOneByOrFail({ id: redelivered.runId })).versionId,
    ).toBe(versionId);
    await change("deactivate", pub2.revision, versionId);
    await request(url, 404, body, headers);
    const v2 = await change("activate", pub2.revision);
    expect(v2.liveUrl).toBe(live.liveUrl);
    const get = await request(`${url}?item=books`, 202, undefined, {
      ...headers,
      "x-event-id": "get-1",
    });
    expect((await runs.findOneByOrFail({ id: get.runId })).versionId).toBe(
      draft.versionId,
    );
    expect(await db.getRepository(WorkflowTriggerEventEntity).count()).toBe(3);
    await api(`credentials/${credentialId}/revoke`, 200, { revision: 1 });
    await request(url, 401, undefined, headers);
  } finally {
    if (original === undefined) delete process.env.WORKFLOW_CREDENTIAL_KEYS;
    else process.env.WORKFLOW_CREDENTIAL_KEYS = original;
    await app.close();
  }
}, 20000);

test("live webhook replies use committed output, retry safely and fall back on suspension", async () => {
  const original = process.env.WORKFLOW_CREDENTIAL_KEYS;
  process.env.WORKFLOW_CREDENTIAL_KEYS = `test:${random()}`;
  const secret = random(),
    write = random(),
    read = random();
  const app = await NestFactory.create<Parameters<typeof configureHttp>[0]>(
    AppModule,
    { bodyParser: false, logger: false, abortOnError: false },
  );
  try {
    configureHttp(app, { production: true, write, read });
    await app.listen(0, "127.0.0.1");
    const root = await app.getUrl();
    const db = app.get(DataSource);
    const runs = db.getRepository(WorkflowRunEntity);
    const deliveries: Promise<unknown>[] = [];
    app.get(RunQueueService).dispatch = async (runId: string) => {
      deliveries.push(executeLeased(runs, runId, executors));
    };
    const { request, api } = client(root, secret, write);
    const { id: credentialId } = await api("credentials", 201, {
      kind: "webhook",
      name: "Test",
      secret,
    });
    const respond = {
      id: "reply",
      label: "Reply",
      x: 400,
      y: 0,
      kind: "respondToWebhook",
      config: {
        status: "201",
        valueMode: "expression",
        value: "{{ $json.body }}",
        headers: '{"X-Workflow-Result":"created"}',
      },
    };
    async function activate(pause = false) {
      const hook = {
        id: "hook",
        label: "Hook",
        x: 0,
        y: 0,
        kind: "webhook",
        config: { method: "POST", credentialId },
      };
      const wait = {
        id: "pause",
        label: "Pause",
        x: 200,
        y: 0,
        kind: "wait",
        config: { mode: "duration", amount: "1", unit: "hours", until: "" },
      };
      const nodes = pause ? [hook, wait, respond] : [hook, respond];
      const edges = nodes.slice(1).map((node, i) => ({
        source: nodes[i].id,
        target: node.id,
        sourcePort: "out",
      }));
      const { id, revision } = await api("workflows", 201, {
        name: "Live JSON",
        nodes,
        edges,
      });
      const pub = await api(`workflows/${id}/publish`, 201, { revision });
      const state = await api(`workflows/${id}/webhook`, 200, {
        action: "activate",
        revision: pub.revision,
        activeVersionId: null,
      });
      return new URL(state.liveUrl).pathname;
    }
    const path = await activate();
    const headers = {
      "x-event-id": "example",
      "x-webhook-secret": secret,
      "Content-Type": "application/json",
    };
    const body = { order: 123 };
    await request(path, 401, body, { "x-event-id": "example" });
    for (let i = 0; i < 2; i++) {
      const res = await fetch(new URL(path, root), {
        method: "POST",
        headers,
        body: JSON.stringify(body),
      });
      expect(res.status).toBe(201);
      expect(res.headers.get("x-workflow-result")).toBe("created");
      expect(res.headers.get("cache-control")).toBe("no-store");
      expect(await res.json()).toEqual(body);
    }
    expect(deliveries).toHaveLength(1);
    await request(path, 409, { order: 124 }, headers);
    const waiting = await request(await activate(true), 202, body, headers);
    expect((await runs.findOneByOrFail({ id: waiting.runId })).status).toBe(
      "waiting",
    );
    await Promise.all(deliveries);
  } finally {
    if (original === undefined) delete process.env.WORKFLOW_CREDENTIAL_KEYS;
    else process.env.WORKFLOW_CREDENTIAL_KEYS = original;
    await app.close();
  }
}, 20000);

test("integration admission pins a version, recovers dispatch and fences polling", async () => {
  const original = process.env.WORKFLOW_CREDENTIAL_KEYS;
  process.env.WORKFLOW_CREDENTIAL_KEYS = `test:${random()}`;
  const secret = random(),
    write = random(),
    read = random();
  const app = await NestFactory.create<Parameters<typeof configureHttp>[0]>(
    AppModule,
    { bodyParser: false, logger: false, abortOnError: false },
  );
  try {
    configureHttp(app, { production: true, write, read });
    await app.listen(0, "127.0.0.1");
    const root = await app.getUrl();
    const db = app.get(DataSource);
    const runs = db.getRepository(WorkflowRunEntity);
    const { api, request } = client(root, secret, write);
    app.get(RunQueueService).dispatch = async () => {
      throw Error("offline");
    };
    const { id: credentialId } = await api("credentials", 201, {
      name: "Signed events",
      secret,
      kind: "webhook",
    });
    const graph = {
      name: "Signed events",
      nodes: [
        {
          id: "hook",
          label: "Hook",
          kind: "webhook",
          x: 0,
          y: 0,
          config: { credentialId, method: "POST" },
        },
        {
          id: "receipt",
          label: "Receipt",
          kind: "output",
          x: 300,
          y: 0,
          config: {},
        },
      ],
      edges: [{ source: "hook", target: "receipt", sourcePort: "out" }],
    };
    const { id, revision, versionId } = await api("workflows", 201, graph);
    const pub = await api(`workflows/${id}/publish`, 201, { revision });
    const path = `workflows/${id}/webhook`;
    const activate = {
      action: "activate" as const,
      activeVersionId: null,
      revision: pub.revision,
      integration: { provider: "signed-json", event: "created" },
    };
    const deactivate = {
      action: "deactivate" as const,
      activeVersionId: versionId,
      revision: pub.revision,
    };
    await api(path, 403, activate, read);
    const live = await api(path, 200, activate);
    expect(live.subscription.event).toBe("created");
    const url = new URL(live.liveUrl, root).pathname;
    const subId = url.split("/").at(-1);
    const event = { type: "created", id: "event-1", body: { count: 1 } };
    const deliver = (status: number, payload = event) => {
      const timestamp = String(Math.floor(Date.now() / 1000));
      const signature = createHmac("sha256", secret)
        .update(`${subId}.${timestamp}.${JSON.stringify(payload)}`)
        .digest("hex");
      return request(url, status, payload, {
        "x-trigger-signature": signature,
        "x-trigger-timestamp": timestamp,
      });
    };
    await request(url, 401, event);
    await deliver(202, { ...event, type: "updated" });
    expect(await runs.countBy({ versionId })).toBe(0);
    const sub = await db.manager.findOneByOrFail(TriggerSubscriptionEntity, {
      id: subId,
    });
    await request(`/webhooks/live/${sub.triggerId}`, 404, event, {
      "x-event-id": "bypass",
      "x-webhook-secret": secret,
    });
    await Promise.all([deliver(503), deliver(503)]);
    expect(await runs.countBy({ versionId })).toBe(1);
    await deliver(409, { ...event, body: { count: 2 } });
    const pending = await db.manager.findOneByOrFail(IntegrationEventEntity, {
      triggerId: sub.triggerId,
    });
    expect(pending.dispatchedAt).toBeNull();
    const recovery = new IntegrationTriggers(db);
    const dispatched: string[] = [];
    await recovery.dispatchPending(async (run) => {
      dispatched.push(run);
    });
    await recovery.dispatchPending(async (run) => {
      dispatched.push(run);
    });
    expect(dispatched).toEqual([pending.runId]);
    await deliver(202);
    const result = await executeLeased(runs, pending.runId, executors);
    expect(result.output?.receipt.out).toMatchObject({
      body: { provider: "signed-json", type: "created", data: event.body },
    });
    await api(path, 200, deactivate);
    await deliver(404);
    const replacement = await api(path, 200, activate);
    expect(replacement.liveUrl).not.toBe(live.liveUrl);
    await deliver(404);
    const newPath = new URL(replacement.liveUrl, root).pathname;
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = createHmac("sha256", secret)
      .update(
        `${newPath.split("/").at(-1)}.${timestamp}.${JSON.stringify(event)}`,
      )
      .digest("hex");
    await request(newPath, 202, event, {
      "x-trigger-signature": signature,
      "x-trigger-timestamp": timestamp,
    });
    expect(await runs.countBy({ versionId })).toBe(1);
    await api(path, 200, deactivate);

    let calls = 0;
    const registry = new TriggerRegistry([
      {
        id: "fixture",
        mode: "poll",
        intervalMs: 60000,
        label: "Fixture",
        events: ["created"],
        async poll({ cursor }) {
          calls++;
          if (calls === 1) throw Error("offline");
          if (calls === 3) await hooks.change(id, deactivate);
          return {
            cursor: "page-1",
            events: [{ ...event, id: cursor ? "stale" : "poll-1" }],
          };
        },
      },
    ]);
    const hooks = new Webhooks(db, root, registry);
    const polling = new IntegrationTriggers(db, registry);
    await hooks.change(id, {
      ...activate,
      integration: { provider: "fixture", event: "created" },
    });
    const subscriptions = db.getRepository(TriggerSubscriptionEntity);
    const current = () =>
      subscriptions.findOneByOrFail({ triggerId: sub.triggerId });
    const due = () =>
      subscriptions.update(
        { triggerId: sub.triggerId },
        { nextAt: new Date(0) },
      );
    await expect(polling.pollDue()).rejects.toThrow();
    expect(await current()).toMatchObject({ cursor: null, failures: 1 });
    await due();
    await Promise.all([polling.pollDue(), polling.pollDue()]);
    expect(calls).toBe(2);
    expect(await current()).toMatchObject({ cursor: "page-1", failures: 0 });
    await due();
    await expect(polling.pollDue()).rejects.toThrow();
    expect(await runs.countBy({ versionId })).toBe(2);
  } finally {
    if (original === undefined) delete process.env.WORKFLOW_CREDENTIAL_KEYS;
    else process.env.WORKFLOW_CREDENTIAL_KEYS = original;
    await app.close();
  }
}, 20000);

test("GitHub trigger sync, authenticated admission, worker and cleanup", async () => {
  const original = process.env.WORKFLOW_CREDENTIAL_KEYS,
    base = process.env.WORKFLOW_WEBHOOK_BASE_URL;
  process.env.WORKFLOW_CREDENTIAL_KEYS = `test:${random()}`;
  process.env.WORKFLOW_WEBHOOK_BASE_URL = "https://events.example";
  const secret = `github_pat_${random()}`,
    write = random(),
    read = random();
  const app = await NestFactory.create<Parameters<typeof configureHttp>[0]>(
    AppModule,
    { bodyParser: false, logger: false, abortOnError: false },
  );
  try {
    configureHttp(app, { production: true, write, read });
    await app.listen(0, "127.0.0.1");
    const db = app.get(DataSource),
      runs = db.getRepository(WorkflowRunEntity);
    const { api, request } = client(await app.getUrl(), secret, write);
    app.get(RunQueueService).dispatch = async () => {};
    const { id: credentialId } = await api("credentials", 201, {
      name: "GitHub trigger test",
      secret,
      kind: "githubPat",
    });
    const repository = "owner/demo";
    const { id, revision, versionId } = await api("workflows", 201, {
      name: "Github events",
      nodes: [
        {
          id: "hook",
          kind: "githubTrigger",
          config: {
            credentialId,
            repository,
            event: "push",
            branch: "main",
            action: "",
          },
          label: "Push",
          x: 0,
          y: 0,
        },
        {
          id: "receipt",
          kind: "output",
          config: {},
          label: "Output",
          x: 300,
          y: 0,
        },
      ],
      edges: [{ source: "hook", target: "receipt", sourcePort: "out" }],
    });
    const pub = await api(`workflows/${id}/publish`, 201, { revision });
    const path = `workflows/${id}/webhook`;
    const activate = {
      action: "activate",
      github: true,
      revision: pub.revision,
      activeVersionId: null,
    };
    await api(path, 403, activate, read);
    expect((await api(path, 200, activate)).github.state).toBe("registering");
    await api(`versions/${versionId}/runs`, 409, {});
    let calls = 0,
      key = "",
      url = "";
    const service = new GithubHooksService(
      db,
      undefined,
      async (access, hook) => {
        calls++;
        if (calls === 1) throw Error("offline");
        if (access.token !== secret) throw Error("wrong credential");
        key = hook.secret;
        url = new URL(hook.url).pathname;
        return hook.remove ? null : "123";
      },
    );
    await expect(service.syncDue()).rejects.toThrow();
    expect((await api(path, 200)).github.state).toBe("retrying");
    await db.query("UPDATE github_hooks SET next_at=now()");
    await Promise.all([service.syncDue(), service.syncDue()]);
    expect(calls).toBe(2);
    expect((await api(path, 200)).github.state).toBe("active");
    const deliveryId = crypto.randomUUID();
    function send(status: number, ref = "main", signatureKey = key) {
      const payload = {
        repository: { full_name: repository },
        sender: { login: "dev" },
        ref: `refs/heads/${ref}`,
        after: "abc",
      };
      const signature = createHmac("sha256", signatureKey)
        .update(JSON.stringify(payload))
        .digest("hex");
      return request(url, status, payload, {
        "x-hub-signature-256": `sha256=${signature}`,
        "x-github-event": "push",
        "x-github-hook-id": "123",
        "x-github-delivery": deliveryId,
      });
    }
    await send(401, "main", random());
    await send(202, "dev");
    expect(await runs.countBy({ versionId })).toBe(0);
    await Promise.all([send(202), send(202)]);
    expect(await runs.countBy({ versionId })).toBe(1);
    const run = await runs.findOneByOrFail({ versionId });
    expect(
      (await executeLeased(runs, run.id, executors)).output?.receipt.out,
    ).toMatchObject({
      body: {
        provider: "github",
        type: "push",
        data: { branch: "main", after: "abc" },
      },
    });
    await api(path, 200, {
      action: "deactivate",
      revision: pub.revision,
      activeVersionId: versionId,
    });
    await send(404);
    await service.syncDue();
    expect(calls).toBe(3);
    expect((await api(path, 200)).githubCleanup).toBe(0);
    // Exercise the same credential through the scheduler without a public URL.
    const draft = await api("workflows", 201, {
      name: "Issue updates",
      nodes: [
        {
          id: "hook",
          kind: "githubTrigger",
          config: {
            credentialId,
            repository,
            event: "issue_updates",
            branch: "",
            action: "",
          },
          label: "Issues",
          x: 0,
          y: 0,
        },
        {
          id: "receipt",
          kind: "output",
          config: {},
          label: "Output",
          x: 300,
          y: 0,
        },
      ],
      edges: [{ source: "hook", target: "receipt", sourcePort: "out" }],
    });
    const published = await api(`workflows/${draft.id}/publish`, 201, {
      revision: draft.revision,
    });
    const local = new Webhooks(db, "http://127.0.0.1:3000");
    const active = await local.change(draft.id, {
      ...activate,
      action: "activate",
      github: true,
      revision: published.revision,
    });
    expect(active.liveUrl).toBeNull();
    expect(active.subscription).toMatchObject({
      provider: "github",
      mode: "poll",
    });
    expect(active.github).toBeUndefined();
    const subscriptions = db.getRepository(TriggerSubscriptionEntity);
    const state = () =>
      subscriptions.findOneByOrFail({ sourceId: credentialId });
    const due = () =>
      subscriptions.update({ sourceId: credentialId }, { nextAt: new Date(0) });
    const initial = (await state()).cursor;
    let reads = 0;
    const polling = new IntegrationTriggers(
      db,
      schedulerTriggers(db, undefined, async (access, repo, cursor) => {
        reads++;
        if (access.token !== secret || repo !== repository || !cursor)
          throw Error("Invalid polling context.");
        if (reads === 1) throw Error("offline");
        if (reads === 4)
          await api(`credentials/${credentialId}/revoke`, 200, { revision: 1 });
        return {
          events: [
            {
              type: "issue_updates",
              id: reads === 4 ? "late" : "sample",
              body: {
                repository: { full_name: repo },
                issue: {
                  number: 42,
                  id: 1,
                  title: "Review",
                  state: "open",
                  updated_at: "2026-01-01T00:00:00Z",
                },
              },
            },
          ],
          hasMore: reads === 2,
          cursor: "1767225600,1",
        };
      }),
    );
    await expect(polling.pollDue()).rejects.toThrow();
    expect(await state()).toMatchObject({ failures: 1, cursor: initial });
    await due();
    await Promise.all([polling.pollDue(), polling.pollDue()]);
    expect(reads).toBe(2);
    expect(await state()).toMatchObject({
      failures: 0,
      cursor: "1767225600,1",
    });
    expect(Number((await state()).nextAt) - Date.now()).toBeLessThanOrEqual(
      10000,
    );
    await due();
    await polling.pollDue();
    expect(Number((await state()).nextAt) - Date.now()).toBeGreaterThan(30000);
    const where = { versionId: draft.versionId };
    const polled = await runs.findOneByOrFail(where);
    expect(
      (await executeLeased(runs, polled.id, executors)).output?.receipt.out,
    ).toMatchObject({
      body: { type: "issue_updates", data: { issue: { number: 42 } } },
    });
    await due();
    await expect(polling.pollDue()).rejects.toThrow();
    await due();
    await expect(polling.pollDue()).rejects.toThrow();
    expect(reads).toBe(4);
    expect(await runs.countBy(where)).toBe(1);
    await local.change(draft.id, {
      action: "deactivate",
      revision: published.revision,
      activeVersionId: draft.versionId,
    });
  } finally {
    if (original === undefined) delete process.env.WORKFLOW_CREDENTIAL_KEYS;
    else process.env.WORKFLOW_CREDENTIAL_KEYS = original;
    if (base === undefined) delete process.env.WORKFLOW_WEBHOOK_BASE_URL;
    else process.env.WORKFLOW_WEBHOOK_BASE_URL = base;
    await app.close();
  }
}, 20000);

test("Slack challenges, signed channel fan-out, scheduler recovery and workflow deactivation", async () => {
  const env = {
    WORKFLOW_WEBHOOK_BASE_URL: "https://events.example",
    SLACK_EVENTS_APP_ID: "A012345678",
    SLACK_EVENTS_TEAM_ID: "T012345678",
    SLACK_SIGNING_SECRET: random(),
  };
  const saved = Object.keys(env).map((k) => [k, process.env[k]] as const);
  Object.assign(process.env, env);
  const app = await NestFactory.create<Parameters<typeof configureHttp>[0]>(
    AppModule,
    { bodyParser: false, logger: false, abortOnError: false },
  );
  try {
    const write = random(),
      read = random();
    configureHttp(app, { production: true, write, read });
    await app.listen(0, "127.0.0.1");
    const db = app.get(DataSource),
      runs = db.getRepository(WorkflowRunEntity);
    const { api, request } = client(
      await app.getUrl(),
      env.SLACK_SIGNING_SECRET,
      write,
    );
    const channel = "C012345678";
    async function subscribe(name: string, filter: string) {
      const { id, revision, versionId } = await api("workflows", 201, {
        name,
        nodes: [
          {
            id: "hook",
            label: "Mention",
            kind: "slackTrigger",
            x: 0,
            y: 0,
            config: { event: "app_mention", channel: filter },
          },
          {
            id: "end",
            label: "Result",
            kind: "output",
            x: 300,
            y: 0,
            config: {},
          },
        ],
        edges: [{ source: "hook", sourcePort: "out", target: "end" }],
      });
      const pub = await api(`workflows/${id}/publish`, 201, { revision });
      const path = `workflows/${id}/webhook`;
      const active = await api(path, 200, {
        action: "activate",
        slack: true,
        revision: pub.revision,
        activeVersionId: null,
      });
      expect(active.slackBound).toBe(true);
      return {
        versionId,
        stop: () =>
          api(path, 200, {
            action: "deactivate",
            revision: pub.revision,
            activeVersionId: versionId,
          }),
      };
    }
    const first = await subscribe("Slack one", channel),
      second = await subscribe("Slack two", ""),
      other = await subscribe("Slack three", "C00000000");
    function send(
      payload: unknown,
      status = 200,
      key = env.SLACK_SIGNING_SECRET,
    ) {
      const timestamp = String(Math.floor(Date.now() / 1000));
      const signature = createHmac("sha256", key)
        .update(`v0:${timestamp}:${JSON.stringify(payload)}`)
        .digest("hex");
      return request("/webhooks/slack/events", status, payload, {
        "x-slack-signature": `v0=${signature}`,
        "x-slack-request-timestamp": timestamp,
      });
    }
    expect(
      await send({ type: "url_verification", challenge: "proof" }),
    ).toEqual({ challenge: "proof" });
    const event = {
      type: "event_callback",
      api_app_id: env.SLACK_EVENTS_APP_ID,
      team_id: env.SLACK_EVENTS_TEAM_ID,
      event_id: "Ev01",
      event: {
        type: "app_mention",
        text: "hello",
        user: "U123",
        ts: "1.1",
        channel,
      },
    };
    await send(event, 401, random());
    await send({ ...event, team_id: "T123456789" }, 401);
    await Promise.all([send(event), send(event)]);
    const service = new IntegrationTriggers(db);
    const queued: string[] = [];
    // Other scenarios in this file share the disposable database.
    for (const { versionId } of [first, second]) {
      expect(await runs.countBy({ versionId })).toBe(1);
      const run = await runs.findOneByOrFail({ versionId });
      await service.dispatchPending(async (id) => {
        queued.push(id);
      }, run.id);
    }
    expect(queued.length).toBe(2);
    expect(await runs.countBy({ versionId: other.versionId })).toBe(0);
    for (const runId of queued)
      expect(
        (await executeLeased(runs, runId, executors)).output?.end.out,
      ).toMatchObject({
        body: { provider: "slack", data: { text: "hello", channel } },
      });
    // Same delivery identity with changed content must never start another run.
    await send({ ...event, event: { ...event.event, text: "changed" } }, 409);
    process.env.SLACK_EVENTS_TEAM_ID = "T123456789";
    await send({ ...event, event_id: "EvOther", team_id: "T123456789" });
    expect(await runs.countBy({ versionId: first.versionId })).toBe(1);
    expect(await runs.countBy({ versionId: second.versionId })).toBe(1);
    process.env.SLACK_EVENTS_TEAM_ID = env.SLACK_EVENTS_TEAM_ID;
    await first.stop();
    await send({ ...event, event_id: "Ev02" });
    expect(await runs.countBy({ versionId: first.versionId })).toBe(1);
    expect(await runs.countBy({ versionId: second.versionId })).toBe(2);
    await second.stop();
    await other.stop();
  } finally {
    for (const [k, v] of saved)
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    await app.close();
  }
}, 20000);

test("Notion signed page events are admitted once and executed on the pinned graph", async () => {
  const env = {
    WORKFLOW_WEBHOOK_BASE_URL: "https://events.example",
    NOTION_WEBHOOK_INTEGRATION_ID: crypto.randomUUID(),
    NOTION_WEBHOOK_SUBSCRIPTION_ID: crypto.randomUUID(),
    NOTION_WEBHOOK_WORKSPACE_ID: crypto.randomUUID(),
    NOTION_WEBHOOK_VERIFICATION_TOKEN: random(),
  };
  const saved = Object.keys(env).map((k) => [k, process.env[k]] as const);
  Object.assign(process.env, env);
  const app = await NestFactory.create<Parameters<typeof configureHttp>[0]>(
    AppModule,
    { bodyParser: false, logger: false, abortOnError: false },
  );
  try {
    const write = random(),
      read = random();
    configureHttp(app, { production: true, write, read });
    await app.listen(0, "127.0.0.1");
    const db = app.get(DataSource),
      runs = db.getRepository(WorkflowRunEntity);
    const { api, request } = client(
      await app.getUrl(),
      env.NOTION_WEBHOOK_VERIFICATION_TOKEN,
      write,
    );
    const page = crypto.randomUUID();
    async function subscribe(name: string, filter: string) {
      const { id, revision, versionId } = await api("workflows", 201, {
        name,
        nodes: [
          {
            id: "hook",
            label: "Page",
            kind: "notionTrigger",
            x: 0,
            y: 0,
            config: { event: "page.content_updated", pageId: filter },
          },
          {
            id: "end",
            label: "Result",
            kind: "output",
            x: 300,
            y: 0,
            config: {},
          },
        ],
        edges: [{ source: "hook", sourcePort: "out", target: "end" }],
      });
      const pub = await api(`workflows/${id}/publish`, 201, { revision });
      const path = `workflows/${id}/webhook`;
      const active = await api(path, 200, {
        action: "activate",
        notion: true,
        revision: pub.revision,
        activeVersionId: null,
      });
      expect(active.notionBound).toBe(true);
      return {
        versionId,
        stop: () =>
          api(path, 200, {
            action: "deactivate",
            revision: pub.revision,
            activeVersionId: versionId,
          }),
      };
    }

    const first = await subscribe("Page edits", page);
    const other = await subscribe("Other page", crypto.randomUUID());
    const event = {
      integration_id: env.NOTION_WEBHOOK_INTEGRATION_ID,
      subscription_id: env.NOTION_WEBHOOK_SUBSCRIPTION_ID,
      workspace_id: env.NOTION_WEBHOOK_WORKSPACE_ID,
      id: crypto.randomUUID(),
      entity: { type: "page", id: page },
      type: "page.content_updated",
      timestamp: new Date().toISOString(),
    };
    const send = (
      payload: unknown,
      status = 200,
      key = env.NOTION_WEBHOOK_VERIFICATION_TOKEN,
    ) =>
      request("/webhooks/notion", status, payload, {
        "x-notion-signature": `sha256=${createHmac("sha256", key).update(JSON.stringify(payload)).digest("hex")}`,
      });
    await send(event, 401, random());
    await request("/webhooks/notion", 404, { verification_token: random() });
    await Promise.all([send(event), send({ ...event, attempt_number: 2 })]);
    const { versionId } = first;
    expect(await runs.countBy({ versionId })).toBe(1);
    expect(await runs.countBy({ versionId: other.versionId })).toBe(0);
    const run = await runs.findOneByOrFail({ versionId });
    await new IntegrationTriggers(db).dispatchPending(async (id) => {
      expect(
        (await executeLeased(runs, id, executors)).output?.end.out,
      ).toMatchObject({
        body: {
          provider: "notion",
          data: { pageId: page.replaceAll("-", "") },
        },
      });
    }, run.id);
    await first.stop();
    await send({ ...event, id: crypto.randomUUID() });
    expect(await runs.countBy({ versionId })).toBe(1);
    await other.stop();
  } finally {
    for (const [k, v] of saved)
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    await app.close();
  }
}, 20000);
