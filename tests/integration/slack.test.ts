import "reflect-metadata";
import { expect, test } from "bun:test";
import { randomBytes } from "node:crypto";
import { NestFactory } from "@nestjs/core";
import { NodeAttemptEntity, WorkflowRunEntity } from "@workflow/database";
import { executeLeased } from "@workflow/orchestrator";
import { jobName } from "@workflow/queue";
import { createRedisLimiter } from "@workflow/rate-limiter";
import { DataSource } from "typeorm";
import { AppModule } from "../../apps/api/src/app.module";
import { configureHttp } from "../../apps/api/src/http.config";
import { ExecutionEngineService } from "../../apps/api/src/modules/executions/services/execution-engine.service";
import { processRun } from "../../apps/worker/src/processors/workflow.processor";
import { useTestDatabase } from "./fixtures/database";

useTestDatabase();
test("Slack tests identity, lists channels and delivers once with a leased bot", async () => {
  const previous = new Map(
    [
      "EXECUTION_MODE",
      "WORKFLOW_HTTP_TARGETS",
      "WORKFLOW_CREDENTIAL_KEYS",
      "WORKFLOW_ENV",
    ].map((k) => [k, process.env[k]]),
  );
  const secret = `xoxb-${randomBytes(24).toString("hex")}`;
  const quota =
    process.env.TEST_REDIS === "1" ? createRedisLimiter() : undefined;
  let calls = 0;
  const original = globalThis.fetch;
  process.env.EXECUTION_MODE = quota ? "queue" : "in-process";
  process.env.WORKFLOW_ENV = "local";
  process.env.WORKFLOW_CREDENTIAL_KEYS = `test:${randomBytes(32).toString("hex")}`;
  process.env.WORKFLOW_HTTP_TARGETS = "[]";
  const app = await NestFactory.create<Parameters<typeof configureHttp>[0]>(
    AppModule,
    { bodyParser: false, logger: false, abortOnError: false },
  );
  try {
    configureHttp(app, { production: false });
    await app.listen(0, "127.0.0.1");
    const root = await app.getUrl();
    globalThis.fetch = Object.assign(
      async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
        const url = new URL(
          input instanceof Request ? input.url : String(input),
        );
        if (url.origin === root) return original(input, init);
        if (
          url.origin !== "https://slack.com" ||
          new Headers(init?.headers).get("authorization") !== `Bearer ${secret}`
        )
          throw Error("Unexpected destination or authentication");
        const channel = "C01234567";
        switch (url.pathname) {
          case "/api/auth.test":
            return Response.json({
              ok: true,
              team_id: "T123",
              bot_id: "B123",
              privateField: "discard-me",
            });
          case "/api/conversations.list":
            return Response.json({
              ok: true,
              channels: [
                {
                  id: channel,
                  name: "orders",
                  is_member: true,
                  privateField: "discard-me",
                },
              ],
            });
          case "/api/chat.postMessage": {
            calls++;
            const payload = JSON.parse(String(init?.body));
            return Response.json({
              ok: payload.channel === channel && payload.text === "Order ready",
              channel,
              ts: "123.456",
              message: { privateField: "discard-me" },
            });
          }
          default:
            throw Error("Unexpected operation");
        }
      },
      original,
    );
    const post = async (path: string, body: unknown, status = 201) => {
      const res = await fetch(`${root}/playground/${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      expect(res.status).toBe(status);
      const text = await res.text();
      expect(text.includes(secret)).toBe(false);
      expect(text.includes("discard-me")).toBe(false);
      return JSON.parse(text);
    };
    const { id: credentialId } = await post("credentials", {
      name: "Fixture",
      kind: "slackBot",
      secret,
    });
    expect(
      await post(`credentials/${credentialId}/slack/test`, {}, 200),
    ).toEqual({ connected: true, workspaceId: "T123" });
    expect(
      await post(
        `credentials/${credentialId}/slack/channels`,
        { privateOnly: false, cursor: "" },
        200,
      ),
    ).toEqual({ channels: [{ id: "C01234567", name: "orders" }], next: "" });
    const graph = {
      nodes: [
        {
          id: "start",
          kind: "manual",
          config: { json: '{"payload":"Order ready"}' },
        },
        {
          id: "send",
          kind: "slackSend",
          config: {
            definitionVersion: "1",
            channel: "C01234567",
            credentialId,
            valueMode: "expression",
            value: "{{ $json.payload }}",
          },
        },
      ],
      edges: [{ source: "start", target: "send", sourcePort: "out" }],
    };
    const draft = {
      ...graph,
      name: "HTTP fixture",
      nodes: graph.nodes.map((n) => ({ ...n, x: 0, y: 0, label: n.id })),
    };
    const other = await post("credentials", {
      name: "Other fixture",
      kind: "bearer",
      secret,
    });
    await post(`credentials/${other.id}/slack/test`, {}, 400);
    const invalid = await post("workflows", {
      ...draft,
      name: "Wrong kind",
      nodes: draft.nodes.map((n) =>
        n.id === "send"
          ? { ...n, config: { ...n.config, credentialId: other.id } }
          : n,
      ),
    });
    await post(
      `workflows/${invalid.id}/publish`,
      { revision: invalid.revision },
      400,
    );
    const { id, revision, versionId } = await post("workflows", draft);
    const publish = (status: number) =>
      post(`workflows/${id}/publish`, { revision }, status);
    await post("execute", graph, 400);
    await publish(201);
    expect(calls).toBe(0);
    const db = app.get(DataSource),
      runs = db.getRepository(WorkflowRunEntity);
    async function run() {
      const { id: runId } = await app
        .get(ExecutionEngineService)
        .enqueue(versionId);
      await processRun(
        {
          execute: (key, handlers) => executeLeased(runs, key, handlers, quota),
        },
        { id: runId, name: jobName, data: { runId } },
      );
      const saved = await runs.findOneByOrFail({ id: runId });
      const attempts = await db
        .getRepository(NodeAttemptEntity)
        .findBy({ runId });
      expect(JSON.stringify([saved, attempts]).includes(secret)).toBe(false);
      expect(JSON.stringify([saved, attempts]).includes("discard-me")).toBe(
        false,
      );
      return saved;
    }
    const success = await run();
    expect(success.status).toBe("succeeded");
    expect(success.output?.send).toEqual({
      out: { channel: "C01234567", ts: "123.456" },
    });
    expect(calls).toBe(1);

    await post(`credentials/${credentialId}/revoke`, { revision: 1 }, 200);
    await post(`credentials/${credentialId}/slack/test`, {}, 400);
    expect((await run()).status).toBe("failed");
    expect(calls).toBe(1);
  } finally {
    quota?.close();
    globalThis.fetch = original;
    for (const [k, v] of previous)
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    await app.close();
  }
}, 15000);
