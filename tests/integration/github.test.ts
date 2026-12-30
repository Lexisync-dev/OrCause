import "reflect-metadata";
import { expect, test } from "bun:test";
import { randomBytes } from "node:crypto";
import { NestFactory } from "@nestjs/core";
import { NodeAttemptEntity, WorkflowRunEntity } from "@workflow/database";
import { executeLeased } from "@workflow/orchestrator";
import { jobName } from "@workflow/queue";
import { DataSource } from "typeorm";
import { AppModule } from "../../apps/api/src/app.module";
import { configureHttp } from "../../apps/api/src/http.config";
import { ExecutionEngineService } from "../../apps/api/src/modules/executions/services/execution-engine.service";
import { processRun } from "../../apps/worker/src/processors/workflow.processor";
import { useTestDatabase } from "./fixtures/database";

useTestDatabase();
test("GitHub checks repository access and sends expression results only for active published leases", async () => {
  const previous = new Map(
    ["WORKFLOW_HTTP_TARGETS", "WORKFLOW_CREDENTIAL_KEYS", "WORKFLOW_ENV"].map(
      (k) => [k, process.env[k]],
    ),
  );
  const secret = `github_pat_${randomBytes(24).toString("hex")}`;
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
        if (
          url.origin !== "https://api.github.com" ||
          new Headers(init?.headers).get("authorization") !== `Bearer ${secret}`
        )
          throw Error("Unexpected destination or authentication");
        switch (url.pathname) {
          case "/user":
            return Response.json({ login: "fixture", email: "discard-me" });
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
    const { id: credentialId } = await post("credentials", {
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
        { execute: (key, handlers) => executeLeased(runs, key, handlers) },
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
    await post(`credentials/${credentialId}/revoke`, { revision: 1 }, 200);
    await post(`credentials/${credentialId}/github/test`, {}, 400);
    expect((await run()).status).toBe("failed");
    expect(calls).toBe(2);
  } finally {
    globalThis.fetch = original;
    for (const [k, v] of previous)
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    await app.close();
  }
}, 15000);
