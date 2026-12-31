import "reflect-metadata";
import { expect, test } from "bun:test";
import { NestFactory } from "@nestjs/core";
import { NodeAttemptEntity, WorkflowRunEntity } from "@workflow/database";
import { initialConfig } from "@workflow/node-definitions";
import { executeLeased } from "@workflow/orchestrator";
import { jobName } from "@workflow/queue";
import { DataSource } from "typeorm";
import { AppModule } from "../../apps/api/src/app.module";
import { configureHttp } from "../../apps/api/src/http.config";
import { ExecutionEngineService } from "../../apps/api/src/modules/executions/services/execution-engine.service";
import { processRun } from "../../apps/worker/src/processors/workflow.processor";
import { useTestDatabase } from "./fixtures/database";

const port = Number(process.env.PG_FIXTURE_PORT);
if (port) useTestDatabase();
test.skipIf(!port)(
  "PostgreSQL credential, catalog and leased actions on a disposable external cluster",
  async () => {
    const password = process.env.PG_FIXTURE_PASSWORD;
    if (
      !password ||
      process.env.WORKFLOW_ENV !== "local" ||
      port === Number(process.env.POSTGRES_PORT)
    )
      throw Error("Use scripts/test-postgres.sh");
    const previous = process.env.WORKFLOW_POSTGRES_TARGETS;
    process.env.WORKFLOW_POSTGRES_TARGETS = JSON.stringify([
      {
        id: "fixture",
        host: "127.0.0.1",
        port,
        database: "external",
        user: "app_writer",
        tls: "disable",
        allowWrites: true,
        allowQuery: true,
      },
    ]);
    const app = await NestFactory.create<Parameters<typeof configureHttp>[0]>(
      AppModule,
      { bodyParser: false, logger: false, abortOnError: false },
    );
    try {
      configureHttp(app, { production: false });
      await app.listen(0, "127.0.0.1");
      const base = await app.getUrl();
      const db = app.get(DataSource);
      async function post(path: string, body: unknown, status = 200) {
        const res = await fetch(`${base}/playground/${path}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        const result = await res.json();
        expect(JSON.stringify(result).includes(String(password))).toBe(false);
        expect(res.status).toBe(status);
        return result;
      }
      const { id } = await post(
        "credentials",
        { name: "Reporting", kind: "postgres", secret: `fixture:${password}` },
        201,
      );
      const target = `credentials/${id}/postgres`;
      await post(`${target}/test`, {});
      expect(
        (await post(`${target}/catalog`, { schema: "public" })).names,
      ).toEqual(["orders"]);
      expect(
        (await post(`${target}/catalog`, { schema: "public", table: "orders" }))
          .names,
      ).toEqual(["id", "label"]);
      const runs = db.getRepository(WorkflowRunEntity);
      async function run(version: string) {
        const { id: runId } = await app
          .get(ExecutionEngineService)
          .enqueue(version);
        await processRun(
          { execute: (key, handlers) => executeLeased(runs, key, handlers) },
          { id: runId, name: jobName, data: { runId } },
        );
        const record = await runs.findOneByOrFail({ id: runId });
        const attempts = await db
          .getRepository(NodeAttemptEntity)
          .findBy({ runId });
        expect(
          JSON.stringify([record, attempts]).includes(String(password)),
        ).toBe(false);
        return record;
      }
      async function publish(operation: string, input: unknown, extra = {}) {
        const graph = {
          nodes: [
            {
              id: "start",
              kind: "manual",
              config: { json: JSON.stringify({ input }) },
            },
            {
              id: "action",
              kind: "postgres",
              config: {
                ...initialConfig("postgres"),
                credentialId: id,
                operation,
                table: "orders",
                valueMode: "expression",
                value: "{{ $json.input }}",
                ...extra,
              },
            },
          ],
          edges: [{ source: "start", target: "action", sourcePort: "out" }],
        };
        await post("execute", graph, 400);
        const draft = await post(
          "workflows",
          {
            name: operation,
            nodes: graph.nodes.map((n) => ({ ...n, x: 0, y: 0, label: n.id })),
            edges: graph.edges,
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
      async function action(operation: string, value: unknown, extra = {}) {
        return (await run(await publish(operation, value, extra))).output
          ?.action?.out;
      }
      for (const n of [1, 2])
        expect(await action("insert", { id: n, label: "pending" })).toEqual({
          rowCount: 1,
          rows: [],
        });
      const oversized = await publish(
        "update",
        { set: { label: "invalid" }, where: { label: "pending" } },
        { limit: "1" },
      );
      expect((await run(oversized)).status).toBe("failed");
      expect(
        await action(
          "select",
          { label: "pending" },
          { orderBy: "id", direction: "desc", limit: "1" },
        ),
      ).toEqual({ rowCount: 1, rows: [{ id: 2, label: "pending" }] });
      await action("upsert", { id: 1, label: "ready" });
      const query = await publish("query", [1], {
        sql: "SELECT label FROM public.orders WHERE id = $1",
      });
      expect((await run(query)).output?.action?.out).toEqual({
        rowCount: 1,
        rows: [{ label: "ready" }],
      });
      expect(
        await action("update", { set: { label: "done" }, where: { id: 2 } }),
      ).toEqual({ rowCount: 1, rows: [] });
      expect(await action("delete", { id: 2 })).toEqual({
        rowCount: 1,
        rows: [],
      });
      await post(`credentials/${id}/revoke`, { revision: 1 });
      await post(`${target}/test`, {}, 400);
      expect((await run(query)).status).toBe("failed");
    } finally {
      await app.close();
      if (previous === undefined) delete process.env.WORKFLOW_POSTGRES_TARGETS;
      else process.env.WORKFLOW_POSTGRES_TARGETS = previous;
    }
  },
  30000,
);
