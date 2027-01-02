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
for (const mode of ["oauth", "manual"] as const)
  test(
    `GitHub ${mode} checks repository access and sends expression results only for active published leases`,
    () => runScenario(mode),
    15000,
  );
async function runScenario(mode: "manual" | "oauth") {
  const env = {
    EXECUTION_MODE: process.env.TEST_REDIS === "1" ? "queue" : "in-process",
    OAUTH_WEB_ORIGIN: "https://work.example",
    OAUTH_GITHUB_CLIENT_ID: "test",
    OAUTH_GITHUB_CLIENT_SECRET: "test-private",
    OAUTH_GITHUB_SCOPE: "public_repo",
    OAUTH_GOOGLE_CLIENT_ID: "demo.apps.googleusercontent.com",
    OAUTH_GOOGLE_CLIENT_SECRET: "test-private",
    OAUTH_SLACK_PRIVATE: "false",
    OAUTH_SLACK_CLIENT_ID: "test",
    OAUTH_SLACK_CLIENT_SECRET: "test-private",
  };
  let googleRefreshes = 0,
    googleSubject = "314159";
  let refreshes = 0,
    account = 1;
  const previous = new Map(
    [
      ...Object.keys(env),
      "WORKFLOW_HTTP_TARGETS",
      "WORKFLOW_CREDENTIAL_KEYS",
      "WORKFLOW_ENV",
    ].map((k) => [k, process.env[k]]),
  );
  Object.assign(process.env, env);
  const secret = `${mode === "manual" ? "github_pat_" : "gho_"}${randomBytes(24).toString("hex")}`;
  const quota =
    process.env.TEST_REDIS === "1" ? createRedisLimiter() : undefined;
  let calls = 0;
  const original = globalThis.fetch;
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
        if (url.href === "https://oauth2.googleapis.com/token") {
          const fields = new URLSearchParams(String(init?.body));
          if (fields.get("grant_type") === "refresh_token") {
            if (fields.get("refresh_token") !== "google-refresh-fixture")
              throw Error("Wrong refresh grant");
            googleRefreshes++;
            return Response.json({
              access_token: "google-fresh-fixture",
              expires_in: 3600,
              token_type: "Bearer",
            });
          }
          if (
            fields.get("grant_type") !== "authorization_code" ||
            !fields.has("code_verifier")
          )
            throw Error("missing code grant");
          return Response.json({
            access_token: "google-access-fixture",
            refresh_token: "google-refresh-fixture",
            expires_in: 10,
            token_type: "Bearer",
            scope: "openid https://www.googleapis.com/auth/userinfo.email",
          });
        }
        if (url.href === "https://openidconnect.googleapis.com/v1/userinfo") {
          return Response.json({
            sub: googleSubject,
            email: "user@example.org",
            email_verified: true,
          });
        }
        if (url.href === "https://github.com/login/oauth/access_token") {
          const fields = new URLSearchParams(String(init?.body));
          const rotating = fields.has("refresh_token");
          if (rotating) {
            refreshes++;
            if (fields.get("refresh_token") !== "refresh-fixture")
              throw Error("rotation failed");
          } else if (!fields.has("code_verifier")) throw Error("missing PKCE");
          return Response.json({
            token_type: "bearer",
            access_token: rotating ? secret : "temporary",
            refresh_token: "refresh-fixture",
            expires_in: rotating ? 3600 : 10,
            scope: "public_repo",
          });
        }
        if (url.href === "https://slack.com/api/oauth.v2.access")
          return Response.json({
            ok: true,
            token_type: "bot",
            access_token: "slack-fixture",
            scope: "channels:read,chat:write",
          });
        if (url.href === "https://slack.com/api/auth.test")
          return Response.json({
            ok: true,
            bot_id: "B123",
            team_id: "T123",
            team: "Workspace",
          });
        if (
          url.pathname === "/user" &&
          new Headers(init?.headers).get("authorization") === "Bearer temporary"
        )
          return Response.json({ id: account, login: "fixture" });
        if (
          url.origin !== "https://api.github.com" ||
          new Headers(init?.headers).get("authorization") !== `Bearer ${secret}`
        )
          throw Error("Unexpected destination or authentication");
        switch (url.pathname) {
          case "/user":
            if (mode === "manual" && calls === 2)
              return new Response(null, {
                status: 429,
                headers: { "Retry-After": "30" },
              });
            return Response.json({
              id: account,
              login: "fixture",
              email: "discard-me",
            });
          case "/user/repos":
            return Response.json([
              { full_name: "org/project", owner: "discard-me" },
            ]);
          case "/repos/org/project/branches":
            return Response.json([
              { name: "feature/demo", commit: "discard-me" },
            ]);
          case "/repos/org/project/issues": {
            calls++;
            const payload = JSON.parse(String(init?.body));
            if (
              init?.method !== "POST" ||
              payload.body !== "Order ready" ||
              payload.title !== "Report"
            )
              throw Error("Unexpected issue.");
            if (calls === 2)
              return Response.json({ message: "discard-me" }, { status: 422 });
            return Response.json({
              id: 61,
              number: 3,
              html_url: "https://github.com/org/project/issues/3",
              body: "discard-me",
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
    async function connect() {
      const start = async (
        provider = "github",
        reconnect?: { credentialId: string; revision: number },
      ) => {
        const data = { provider, binding: "a".repeat(43) };
        const { url } = await post(
          "credentials/oauth/start",
          { ...data, origin: env.OAUTH_WEB_ORIGIN, reconnect },
          200,
        );
        return {
          ...data,
          state: new URL(url).searchParams.get("state"),
          code: "fixture",
        };
      };
      const finish = (body: unknown, status = 400) =>
        post("credentials/oauth/callback", body, status);
      const expired = await start();
      await app
        .get(DataSource)
        .query(
          "UPDATE oauth_authorizations SET expires_at=now()-interval '1 minute'",
        );
      await finish(expired);
      const denied = await start();
      await finish({ ...denied, code: "" });
      await finish(denied);
      await post(
        "credentials",
        { kind: "googleOAuth", name: "Manual", secret: "invalid" },
        400,
      );
      const consent = { ...(await start("google")), code: "4/example" };
      const google = await finish(consent, 200);
      await finish(consent);
      const verifyGoogle = (status = 200) =>
        post(`credentials/${google.id}/google/test`, {}, status);
      await Promise.all([verifyGoogle(), verifyGoogle()]);
      expect(googleRefreshes).toBe(1);
      const health = (id: string, revision = 1, status = 200) =>
        post(`credentials/oauth/${id}/health`, { revision }, status);
      expect(await health(google.id)).toEqual({
        status: "connected",
        checkedAt: expect.any(String),
      });
      await health(google.id, 2, 400);
      googleSubject = "999";
      expect((await health(google.id)).status).toBe("reconnect");
      await verifyGoogle(400);
      await finish(
        await start("google", { credentialId: google.id, revision: 1 }),
      );
      googleSubject = "314159";
      expect(
        (
          await finish(
            await start("google", { credentialId: google.id, revision: 1 }),
            200,
          )
        ).id,
      ).toBe(google.id);
      const pendingGoogle = await start("google", {
        credentialId: google.id,
        revision: 2,
      });
      await post(`credentials/${google.id}/revoke`, { revision: 2 }, 200);
      await verifyGoogle(400);
      expect(
        await app
          .get(DataSource)
          .query("SELECT 1 FROM oauth_authorizations WHERE credential_id=$1", [
            google.id,
          ]),
      ).toEqual([]);
      await finish(pendingGoogle);
      expect((await health(google.id, 3)).status).toBe("revoked");
      const slack = await finish(await start("slack"), 200);
      await post(`credentials/${slack.id}/slack/test`, {}, 200);
      expect((await health(slack.id)).status).toBe("connected");
      const flow = await start();
      await finish({ ...flow, binding: "b".repeat(43) });
      await finish({ ...flow, provider: "slack" });
      const result = await finish(flow, 200);
      await finish(flow);
      const target = { credentialId: result.id, revision: 1 };
      account = 2;
      await finish(await start("github", target));
      account = 1;
      const stale = await start("github", target);
      expect((await finish(await start("github", target), 200)).id).toBe(
        result.id,
      );
      expect(
        await app
          .get(DataSource)
          .query("SELECT 1 FROM oauth_authorizations WHERE credential_id=$1", [
            result.id,
          ]),
      ).toEqual([]);
      await finish(stale);
      await Promise.all(
        [1, 2, 3].map(() =>
          post(`credentials/${result.id}/github/test`, {}, 200),
        ),
      );
      expect((await health(result.id, 2)).status).toBe("connected");
      expect(refreshes).toBe(1);
      const list = await (await fetch(`${root}/playground/credentials`)).text();
      for (const value of [
        secret,
        "refresh-fixture",
        "slack-fixture",
        "google-access-fixture",
        "google-refresh-fixture",
        "google-fresh-fixture",
        "test-private",
      ])
        expect(list.includes(value)).toBe(false);
      expect(list).toContain("public_repo");
      return result;
    }
    const { id: credentialId } =
      mode === "oauth"
        ? await connect()
        : await post("credentials", {
            name: "Fixture",
            kind: "githubPat",
            secret,
          });
    expect(
      await post(`credentials/${credentialId}/github/test`, {}, 200),
    ).toEqual({ login: "fixture" });
    expect(
      await post(
        `credentials/${credentialId}/github/options`,
        { repository: "", page: 1 },
        200,
      ),
    ).toEqual({ items: ["org/project"], next: null });
    expect(
      await post(
        `credentials/${credentialId}/github/options`,
        { repository: "org/project", page: 1 },
        200,
      ),
    ).toEqual({ items: ["feature/demo"], next: null });
    await post(
      `credentials/${credentialId}/github/options`,
      { repository: "../project", page: 1 },
      400,
    );
    const graph = {
      nodes: [
        {
          id: "start",
          kind: "manual",
          config: { json: '{"payload":"Order ready"}' },
        },
        {
          id: "send",
          kind: "github",
          config: {
            definitionVersion: "1",
            repository: "org/project",
            operation: "createIssue",
            title: "Report",
            number: "",
            branch: "",
            base: "",
            page: "1",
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
      name: "GitHub fixture",
      nodes: graph.nodes.map((n) => ({ ...n, x: 0, y: 0, label: n.id })),
    };
    const other = await post("credentials", {
      name: "Other fixture",
      kind: "bearer",
      secret,
    });
    await post(`credentials/${other.id}/github/test`, {}, 400);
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
      out: {
        id: 61,
        number: 3,
        url: "https://github.com/org/project/issues/3",
      },
    });
    expect(calls).toBe(1);

    const rejected = await run();
    expect(rejected.status).toBe("failed");
    expect(JSON.stringify(rejected)).toContain("GITHUB_INVALID");
    expect(calls).toBe(2);
    if (quota && mode === "manual") {
      await post(`credentials/${credentialId}/github/test`, {}, 400);
      expect((await run()).status).toBe("waiting");
      expect(calls).toBe(2);
    }
    await post(
      `credentials/${credentialId}/revoke`,
      { revision: mode === "oauth" ? 2 : 1 },
      200,
    );
    await post(`credentials/${credentialId}/github/test`, {}, 400);
    expect((await run()).status).toBe("failed");
    expect(calls).toBe(2);
  } finally {
    quota?.close();
    globalThis.fetch = original;
    for (const [k, v] of previous)
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    await app.close();
  }
}
