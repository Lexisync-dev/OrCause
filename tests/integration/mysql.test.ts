import "reflect-metadata";
import { expect, test } from "bun:test";
import { NestFactory } from "@nestjs/core";
import { NodeAttemptEntity, WorkflowRunEntity } from "@workflow/database";
import { initialConfig } from "@workflow/node-definitions";
import { executeLeased } from "@workflow/orchestrator";
import { jobName } from "@workflow/queue";
import { IntegrationTriggers } from "@workflow/triggers";
import { DataSource } from "typeorm";
import { AppModule } from "../../apps/api/src/app.module";
import { configureHttp } from "../../apps/api/src/http.config";
import { ExecutionEngineService } from "../../apps/api/src/modules/executions/services/execution-engine.service";
import { schedulerTriggers } from "../../apps/api/src/modules/webhooks/integration-poll.provider";
import { processRun } from "../../apps/worker/src/processors/workflow.processor";
import { useTestDatabase } from "./fixtures/database";

const port = Number(process.env.MYSQL_FIXTURE_PORT);
if (port) useTestDatabase();
test.skipIf(!port)(
  "MySQL credential, catalog and leased actions on a disposable external cluster",
  async () => {
    const password = process.env.MYSQL_FIXTURE_PASSWORD;
    if (
      !password ||
      process.env.WORKFLOW_ENV !== "local" ||
      port === Number(process.env.POSTGRES_PORT)
    )
      throw Error("Use scripts/test-mysql.sh");
    const previous = process.env.WORKFLOW_MYSQL_TARGETS;
    process.env.WORKFLOW_MYSQL_TARGETS = JSON.stringify([
      {
        id: "fixture",
        host: "127.0.0.1",
        port,
        database: "sales",
        user: "app_writer",
        tls: "disable",
        serverPublicKey: process.env.MYSQL_FIXTURE_PUBLIC_KEY,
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
        { name: "Reporting", kind: "mysql", secret: `fixture:${password}` },
        201,
      );
      const target = `credentials/${id}/mysql`;
      await post(`${target}/test`, {});
      expect(
        (await post(`${target}/catalog`, { schema: "sales" })).names,
      ).toEqual(["changes", "composite", "legacy", "orders"]);
      expect(
        (await post(`${target}/catalog`, { schema: "sales", table: "orders" }))
          .names,
      ).toEqual(["id", "label"]);
      expect((await post(`${target}/catalog`, {})).names).toEqual(["sales"]);
      const source = async (table: string) =>
        (
          await post(`${target}/catalog`, {
            schema: "sales",
            table,
            polling: true,
          })
        ).source;
      expect(await source("changes")).toEqual({
        key: "id",
        timestamps: ["updated_at"],
      });
      expect((await source("composite")).key).toBeNull();
      expect((await source("restricted")).key).toBeNull();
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
              kind: "mysql",
              config: {
                ...initialConfig("mysql"),
                credentialId: id,
                schema: "sales",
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
      expect(
        (await run(await publish("insert", { id: 1 }, { table: "legacy" })))
          .status,
      ).toBe("failed");
      expect(await action("select", {}, { table: "legacy" })).toEqual({
        rowCount: 0,
        rows: [],
      });
      expect(
        (
          await run(
            await publish("query", [], { sql: "SELECT 1 AS constructor" }),
          )
        ).status,
      ).toBe("failed");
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
      const oversizedDelete = await publish(
        "delete",
        { label: "pending" },
        { limit: "1" },
      );
      expect((await run(oversizedDelete)).status).toBe("failed");
      expect(
        await action(
          "select",
          { label: "pending" },
          { columns: "id", orderBy: "id" },
        ),
      ).toEqual({ rowCount: 2, rows: [{ id: 1 }, { id: 2 }] });
      expect(
        await action(
          "select",
          { label: "pending" },
          { orderBy: "id", direction: "desc", limit: "1" },
        ),
      ).toEqual({ rowCount: 1, rows: [{ id: 2, label: "pending" }] });
      expect(
        await action("query", ["literal ? and quotes '"], {
          sql: "SELECT ? AS label",
        }),
      ).toEqual({ rowCount: 1, rows: [{ label: "literal ? and quotes '" }] });
      expect(
        (
          await run(
            await publish("query", [61000], {
              sql: "SELECT SPACE(?) AS oversized",
            }),
          )
        ).status,
      ).toBe("failed");
      expect(
        await action(
          "select",
          {},
          { columns: "id", orderBy: "id", offset: "1" },
        ),
      ).toEqual({ rowCount: 1, rows: [{ id: 2 }] });
      await action("upsert", { id: 1, label: "ready" });
      const query = await publish("query", [1], {
        sql: "SELECT label FROM sales.orders WHERE id = ?",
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
      expect(
        await action("select", {}, { orderBy: "id", offset: "1" }),
      ).toEqual({ rowCount: 0, rows: [] });
      await post(`${target}/catalog`, { schema: "other" }, 400);
      expect(
        (await run(await publish("select", {}, { schema: "other" }))).status,
      ).toBe("failed");
      expect(
        (
          await run(
            await publish("query", [], { sql: "SELECT * FROM restricted" }),
          )
        ).status,
      ).toBe("failed");
      async function activate(table: string, event: string, start: string) {
        const draft = await post(
          "workflows",
          {
            name: `Watch ${table}`,
            nodes: [
              {
                id: "watch",
                label: "Watch",
                kind: "mysqlTrigger",
                x: 0,
                y: 0,
                config: {
                  ...initialConfig("mysqlTrigger"),
                  schema: "sales",
                  credentialId: id,
                  table,
                  event,
                  start,
                  interval: "60",
                },
              },
              {
                id: "end",
                kind: "output",
                label: "Result",
                config: {},
                x: 300,
                y: 0,
              },
            ],
            edges: [{ source: "watch", target: "end", sourcePort: "out" }],
          },
          201,
        );
        const path = `workflows/${draft.id}`;
        const pub = await post(
          `${path}/publish`,
          { revision: draft.revision },
          201,
        );
        await post(
          `${path}/webhook`,
          {
            revision: pub.revision,
            action: "activate",
            mysql: true,
            postgres: true,
            activeVersionId: null,
          },
          400,
        );
        const enable = () =>
          post(`${path}/webhook`, {
            revision: pub.revision,
            action: "activate",
            mysql: true,
            activeVersionId: null,
          });
        expect((await enable()).subscription.provider).toBe("mysql");
        return {
          enable,
          versionId: draft.versionId,
          count: () => runs.countBy({ versionId: draft.versionId }),
          disable: () =>
            post(`${path}/webhook`, {
              revision: pub.revision,
              action: "deactivate",
              activeVersionId: draft.versionId,
            }),
        };
      }
      const poll = () =>
        new IntegrationTriggers(db, schedulerTriggers(db)).pollDue();
      // PostgreSQL now() has microseconds. An immediate JS Date comparison
      // can fall in the same millisecond and miss a supposedly due poll.
      const due = () =>
        db.query(
          "UPDATE trigger_subscriptions SET next_at=to_timestamp(0) WHERE provider='mysql'",
        );
      const orders = await activate("orders", "insert", "latest");
      await due();
      await poll();
      expect(await orders.count()).toBe(0);
      await action("insert", { id: 3, label: "fresh" });
      await due();
      await Promise.all([poll(), poll()]);
      expect(await orders.count()).toBe(1);
      const eventRun = await runs.findOneByOrFail({
        versionId: orders.versionId,
      });
      await processRun(
        { execute: (key, handlers) => executeLeased(runs, key, handlers) },
        { id: eventRun.id, name: jobName, data: { runId: eventRun.id } },
      );
      expect(
        (await runs.findOneByOrFail({ id: eventRun.id })).output?.end.out,
      ).toMatchObject({
        body: {
          provider: "mysql",
          type: "insert",
          data: { row: { id: 3, label: "fresh" } },
        },
      });
      await orders.disable();
      const changes = await activate("changes", "change", "existing");
      await due();
      await poll();
      expect(await changes.count()).toBe(50);
      await due();
      await poll();
      expect(await changes.count()).toBe(51);
      await changes.disable();
      await changes.enable();
      await due();
      await poll();
      await due();
      await poll();
      expect(await changes.count()).toBe(51);
      const updated = await publish(
        "update",
        {
          set: { updated_at: "2026-01-01 00:00:00.000002" },
          where: { id: "9007199254740993" },
        },
        { table: "changes" },
      );
      expect((await run(updated)).status).toBe("succeeded");
      await due();
      await poll();
      expect(await changes.count()).toBe(52);
      const status = async () =>
        (
          await db.query(
            "SELECT cursor,failures,lease,next_at>now() AS delayed FROM trigger_subscriptions WHERE provider='mysql'",
          )
        )[0];
      const before = await status();
      const profiles = process.env.WORKFLOW_MYSQL_TARGETS;
      process.env.WORKFLOW_MYSQL_TARGETS = "[]";
      try {
        await due();
        await expect(poll()).rejects.toThrow();
        expect(await status()).toMatchObject({
          failures: 1,
          lease: null,
          delayed: true,
          cursor: before.cursor,
        });
      } finally {
        process.env.WORKFLOW_MYSQL_TARGETS = profiles;
      }
      await due();
      await poll();
      expect(await status()).toMatchObject({
        failures: 0,
        lease: null,
        delayed: true,
        cursor: before.cursor,
      });
      expect(await changes.count()).toBe(52);
      expect(before.cursor).toContain("000002Z");
      await post(`credentials/${id}/revoke`, { revision: 1 });
      await due();
      await expect(poll()).rejects.toThrow();
      expect(await status()).toMatchObject({
        failures: 1,
        lease: null,
        delayed: true,
        cursor: before.cursor,
      });
      await changes.disable();

      await post(`${target}/test`, {}, 400);
      expect((await run(query)).status).toBe("failed");
    } finally {
      await app.close();
      if (previous === undefined) delete process.env.WORKFLOW_MYSQL_TARGETS;
      else process.env.WORKFLOW_MYSQL_TARGETS = previous;
    }
  },
  30000,
);
