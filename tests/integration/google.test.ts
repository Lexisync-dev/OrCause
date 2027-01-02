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
const cases = [
  {
    service: "sheets",
    scope: "spreadsheets",
    kind: "googleSheets",
    config: {
      spreadsheetId: "demo-sheet-123",
      sheet: "Orders",
      range: "A1:B10",
      operation: "append",
    },
    payload: [["Order ready", 42]],
    url: "https://sheets.googleapis.com/v4/spreadsheets/demo-sheet-123/values/%27Orders%27!A1%3AB10:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS",
    receipt: {
      updates: {
        updatedRows: 1,
        updatedCells: 2,
        updatedRange: "Orders!A2:B2",
      },
    },
    output: { updatedRows: 1, updatedCells: 2, updatedRange: "Orders!A2:B2" },
  },
  {
    service: "gmail",
    scope: "gmail.send",
    kind: "gmailSend",
    config: { to: "ops@example.org", subject: "Review" },
    payload: "Order ready",
    url: "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
    receipt: { id: "abc", threadId: "thread" },
    output: { id: "abc", threadId: "thread" },
  },
] as const;
for (const fixture of cases)
  test(`${fixture.service} requires explicit consent, published lease and a current credential`, async () => {
    const env = {
      WORKFLOW_ENV: "local",
      WORKFLOW_CREDENTIAL_KEYS: `test:${randomBytes(32).toString("hex")}`,
      EXECUTION_MODE: "in-process",
      OAUTH_WEB_ORIGIN: "https://work.example",
      OAUTH_GOOGLE_CLIENT_ID: "demo.apps.googleusercontent.com",
      OAUTH_GOOGLE_CLIENT_SECRET: "demo-private",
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
      let writes = 0,
        refresh = 0;
      const scope = `https://www.googleapis.com/auth/${fixture.scope}`;
      const other = fixture === cases[0] ? cases[1] : cases[0];
      const combined = cases
        .map((c) => `https://www.googleapis.com/auth/${c.scope}`)
        .join(" ");
      let subject = "123456";
      globalThis.fetch = Object.assign(
        async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
          const url = String(input);
          if (url === "https://oauth2.googleapis.com/token") {
            const fields = new URLSearchParams(String(init?.body));
            if (fields.has("refresh_token")) {
              refresh++;
              return Response.json({
                token_type: "Bearer",
                expires_in: 3600,
                access_token: "test-renewed-access",
              });
            }
            return Response.json({
              token_type: "Bearer",
              access_token: "demo-access",
              refresh_token: "demo-refresh",
              expires_in: 10,
              scope:
                fields.get("code") === "combined"
                  ? `openid email ${combined}`
                  : "openid email" +
                    (fields.get("code") === "identity" ? "" : ` ${scope}`),
            });
          }
          if (url === "https://openidconnect.googleapis.com/v1/userinfo")
            return Response.json({
              sub: subject,
              email_verified: true,
              email: "demo@example.org",
            });
          const target = cases.find((c) => c.url === url);
          if (
            !target ||
            new Headers(init?.headers).get("authorization") !==
              "Bearer test-renewed-access" ||
            init?.redirect !== "error"
          )
            throw Error("Unexpected request.");
          writes++;
          return Response.json({ ...target.receipt, private: "discard-me" });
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
      async function connect(service?: string) {
        const args = { binding: "a".repeat(43), provider: "google", service };
        const { url } = await post("credentials/oauth/start", {
          ...args,
          origin: env.OAUTH_WEB_ORIGIN,
        });
        expect(new URL(url).searchParams.get("scope")?.includes(scope)).toBe(
          !!service,
        );
        const body = {
          ...args,
          state: new URL(url).searchParams.get("state"),
          code: service || "identity",
        };
        if (service)
          await post(
            "credentials/oauth/callback",
            { ...body, service: undefined },
            400,
          );
        return (await post("credentials/oauth/callback", body)).id;
      }
      async function publish(
        credentialId: string,
        status: number,
        action: (typeof cases)[number] = fixture,
      ) {
        const graph = {
          nodes: [
            {
              id: "start",
              kind: "manual",
              config: { json: JSON.stringify({ payload: action.payload }) },
            },
            {
              id: "send",
              kind: action.kind,
              config: {
                ...action.config,
                credentialId,
                definitionVersion: "1",
                valueMode: "expression",
                value: "{{ $json.payload }}",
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
            name: action.service,
            nodes: graph.nodes.map((n) => ({ ...n, x: 0, y: 0, label: n.id })),
          },
          201,
        );
        await post(
          `workflows/${draft.id}/publish`,
          { revision: draft.revision },
          status,
        );
        return draft.versionId;
      }
      await publish(await connect(), 400);
      const credentialId = await connect(fixture.service);
      const versionId = await publish(credentialId, 201);
      const db = app.get(DataSource),
        runs = db.getRepository(WorkflowRunEntity);
      async function run(version = versionId) {
        const { id: runId } = await app
          .get(ExecutionEngineService)
          .enqueue(version);
        await processRun(
          {
            execute: (key, handlers) =>
              executeLeased(runs, key, handlers, quota),
          },
          { id: runId, name: jobName, data: { runId } },
        );
        const saved = await runs.findOneByOrFail({ id: runId });
        const attempts = await db
          .getRepository(NodeAttemptEntity)
          .findBy({ runId });
        expect(JSON.stringify([saved, attempts])).not.toMatch(
          /test-renewed-access|demo-refresh|discard-me/,
        );
        return saved;
      }
      expect((await run()).output?.send).toEqual({ out: fixture.output });
      expect(refresh).toBe(1);
      await publish(credentialId, 400, other);
      const args = {
        provider: "google",
        binding: "b".repeat(43),
        services: ["gmail", "sheets"],
      };
      const request = {
        ...args,
        origin: env.OAUTH_WEB_ORIGIN,
        reconnect: { credentialId, revision: 1 },
      };
      const start = "credentials/oauth/start";
      const callback = "credentials/oauth/callback";
      for (const invalid of [
        { ...request, incremental: true, reconnect: undefined },
        {
          ...request,
          incremental: true,
          provider: "github",
          services: undefined,
        },
        { ...request, incremental: true, services: ["unsupportedService"] },
        { ...request, incremental: true, services: ["gmail", "gmail"] },
        { ...request, service: "gmail" },
      ])
        await post(start, invalid, 400);
      const upgrade = async () => {
        const { url } = await post(start, request);
        const params = new URL(url).searchParams;
        expect(params.get("scope")).toBe(`openid email ${combined}`);
        return { ...args, state: params.get("state"), code: "combined" };
      };
      await post(callback, { ...(await upgrade()), code: "partial" }, 400);
      subject = "654321";
      await post(callback, await upgrade(), 400);
      subject = "123456";
      const stale = await upgrade();
      const added = await post(start, {
        ...request,
        incremental: true,
        services: [fixture.service === "gmail" ? "sheets" : "gmail"],
      });
      expect(added.services).toEqual(["sheets", "gmail"]);
      const accepted = {
        ...args,
        services: added.services,
        state: new URL(added.url).searchParams.get("state"),
        code: "combined",
      };
      await post(callback, { ...accepted, services: [fixture.service] }, 400);
      expect((await post(callback, accepted)).id).toBe(credentialId);
      await post(callback, accepted, 400);
      await post(callback, stale, 400);
      await post(
        start,
        {
          ...request,
          reconnect: { credentialId, revision: 2 },
          services: [fixture.service],
        },
        400,
      );
      const secondVersion = await publish(credentialId, 201, other);
      expect((await run(secondVersion)).output?.send).toEqual({
        out: other.output,
      });
      expect((await run()).output?.send).toEqual({ out: fixture.output });
      expect(refresh).toBe(2);
      await post(`credentials/${credentialId}/revoke`, { revision: 2 });
      expect((await run()).status).toBe("failed");
      expect((await run(secondVersion)).status).toBe("failed");
      expect(writes).toBe(3);
    } finally {
      quota?.close();
      globalThis.fetch = original;
      for (const [k, v] of previous)
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      await app.close();
    }
  }, 20000);
