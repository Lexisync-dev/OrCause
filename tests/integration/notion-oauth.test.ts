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
test("Notion consent binds a workspace, target and published worker lease", async () => {
  const page = "11111111111141118111111111111111";
  const bot = "22222222-2222-4222-8222-222222222222";
  let workspace = "33333333-3333-4333-8333-333333333333";
  const env = {
    WORKFLOW_NOTION_TARGETS: JSON.stringify([{ id: "notes", pages: [page] }]),
    OAUTH_NOTION_TARGET: "notes",
    OAUTH_NOTION_CLIENT_ID: "demo",
    OAUTH_NOTION_CLIENT_SECRET: "synthetic-private",
    WORKFLOW_ENV: "local",
    WORKFLOW_CREDENTIAL_KEYS: `test:${randomBytes(32).toString("hex")}`,
    EXECUTION_MODE: "in-process",
    OAUTH_WEB_ORIGIN: "https://work.example",
  };
  const previous = Object.keys(env).map((k) => [k, process.env[k]] as const);
  Object.assign(process.env, env);
  const original = globalThis.fetch;
  const quota =
    process.env.TEST_REDIS === "1" ? createRedisLimiter() : undefined;
  const app = await NestFactory.create<Parameters<typeof configureHttp>[0]>(
    AppModule,
    { bodyParser: false, logger: false, abortOnError: false },
  );
  try {
    configureHttp(app, { production: false });
    await app.listen(0, "127.0.0.1");
    const root = await app.getUrl();

    let reads = 0;
    globalThis.fetch = Object.assign(
      async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
        const url = String(input);
        const headers = new Headers(init?.headers);
        if (init?.redirect !== "error") throw Error();
        if (url === "https://api.notion.com/v1/oauth/token") {
          if (
            headers.get("authorization") !==
              "Basic " +
                Buffer.from("demo:synthetic-private").toString("base64") ||
            headers.get("content-type") !== "application/json" ||
            JSON.parse(String(init?.body)).grant_type !== "authorization_code"
          )
            throw Error();
          return Response.json({
            bot_id: bot,
            workspace_id: workspace,
            access_token: "ntn_synthetic_fixture_only",
            refresh_token: "fake-refresh",
            token_type: "bearer",
          });
        }
        if (
          headers.get("authorization") !== "Bearer ntn_synthetic_fixture_only"
        )
          throw Error();
        if (url === "https://api.notion.com/v1/users/me")
          return Response.json({
            object: "user",
            type: "bot",
            id: bot,
            bot: { workspace_id: workspace, workspace_name: "Example" },
          });
        if (url === "https://api.notion.com/v1/pages/" + page) {
          reads++;
          return Response.json({
            object: "page",
            id: page,
            url: "https://example.org",
            last_edited_time: "2027-01-01",
            properties: {},
            private: "discard-me",
          });
        }
        throw Error();
      },
      original,
    );
    async function post(path: string, data: unknown, status = 200) {
      const res = await original(`${root}/playground/${path}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(data),
      });
      expect(res.status).toBe(status);
      return res.json();
    }

    const args = { provider: "notion", binding: "a".repeat(43) };
    async function start(id?: string) {
      const { url } = await post("credentials/oauth/start", {
        ...args,
        origin: env.OAUTH_WEB_ORIGIN,
        reconnect: id ? { credentialId: id, revision: 1 } : undefined,
      });
      const auth = new URL(url);
      expect(auth.searchParams.get("owner")).toBe("user");
      expect(auth.searchParams.has("scope")).toBe(false);
      return {
        ...args,
        code: "fixture",
        state: auth.searchParams.get("state"),
      };
    }
    const callback = "credentials/oauth/callback";
    const first = await start();
    const { id: credentialId } = await post(callback, first);
    await post(callback, first, 400);
    const health = "credentials/oauth/" + credentialId + "/health";
    expect((await post(health, { revision: 1 })).status).toBe("connected");
    const originalWorkspace = workspace;
    workspace = "44444444-4444-4444-8444-444444444444";
    expect((await post(health, { revision: 1 })).status).toBe("reconnect");
    await post(callback, await start(credentialId), 400);
    workspace = originalWorkspace;
    async function publish(value: string) {
      const graph = {
        nodes: [
          {
            id: "start",
            kind: "manual",
            config: { json: JSON.stringify({ payload: 1 }) },
          },
          {
            id: "send",
            kind: "notion",
            config: {
              operation: "page",
              credentialId,
              definitionVersion: "1",
              valueMode: "fixed",
              value: JSON.stringify({ page: value }),
            },
          },
        ],
        edges: [{ source: "start", target: "send", sourcePort: "out" }],
      };
      await post("execute", graph, 400);
      const draft = await post(
        "workflows",
        {
          ...graph,
          name: "Notion test",
          nodes: graph.nodes.map((n) => ({ ...n, x: 0, y: 0, label: n.id })),
        },
        201,
      );
      await post(
        `workflows/${draft.id}/publish`,
        { revision: draft.revision },
        201,
      );
      return draft.versionId;
    }

    const versionId = await publish(page);
    const db = app.get(DataSource),
      runs = db.getRepository(WorkflowRunEntity);
    async function run(version = versionId) {
      const { id: runId } = await app
        .get(ExecutionEngineService)
        .enqueue(version);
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
      expect(JSON.stringify([saved, attempts])).not.toMatch(
        /ntn_synthetic_fixture_only|fake-refresh|discard-me/,
      );
      return saved;
    }

    expect((await run()).status).toBe("succeeded");
    expect((await run(await publish("a".repeat(32)))).status).toBe("failed");
    process.env.OAUTH_NOTION_TARGET = "other";
    expect((await run()).status).toBe("failed");
    process.env.OAUTH_NOTION_TARGET = "notes";
    await post(callback, await start(credentialId));
    await post(`credentials/${credentialId}/revoke`, { revision: 2 });
    expect((await run()).status).toBe("failed");
    expect(reads).toBe(1);
  } finally {
    quota?.close();
    globalThis.fetch = original;
    for (const [k, v] of previous)
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    await app.close();
  }
}, 20000);
