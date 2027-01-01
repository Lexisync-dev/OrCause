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

const port = Number(process.env.MONGODB_FIXTURE_PORT);
if (port) useTestDatabase();
test.skipIf(!port)(
  "MongoDB credential, catalog and leased actions on a disposable external cluster",
  async () => {
    const password = process.env.MONGODB_FIXTURE_PASSWORD;
    if (
      !password ||
      process.env.WORKFLOW_ENV !== "local" ||
      port === Number(process.env.POSTGRES_PORT)
    )
      throw Error("Use scripts/test-mongodb.sh");
    const previous = process.env.WORKFLOW_MONGODB_TARGETS;
    process.env.WORKFLOW_MONGODB_TARGETS = JSON.stringify([
      {
        id: "fixture",
        host: "127.0.0.1",
        port,
        database: "sales",
        user: "app_writer",
        tls: "disable",
        allowWrites: true,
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
        { name: "Reporting", kind: "mongodb", secret: `fixture:${password}` },
        201,
      );
      const target = `credentials/${id}/mongodb`;
      await post(`${target}/test`, {});

      expect(await post(`${target}/catalog`, {})).toMatchObject({
        database: "sales",
        collections: ["orders"],
      });
      await post(`${target}/catalog`, { collection: "system.users" }, 400);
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
              kind: "mongodb",
              config: {
                ...initialConfig("mongodb"),
                credentialId: id,
                operation,
                collection: "orders",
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

      const date = { $date: "2026-12-01T00:00:00.000Z" };
      const _id = { $oid: "507f1f77bcf86cd799439011" };
      const first = { _id, id: 1, paid: false, order: { date } };
      expect(await action("insertOne", first)).toEqual({ insertedCount: 1 });
      expect(
        await action("insertMany", [
          { id: 2, paid: false },
          { id: 3, paid: true },
        ]),
      ).toEqual({ insertedCount: 2 });
      expect(await action("findOne", { _id })).toEqual({
        documentCount: 1,
        documents: [first],
      });
      expect(
        (await post(`${target}/catalog`, { collection: "orders" })).fields,
      ).toContain("order.date");
      expect(
        await action(
          "find",
          { id: { $gte: 1 } },
          {
            projection: '{"id":1,"_id":0}',
            sort: '{"id":-1}',
            offset: "1",
            limit: "1",
          },
        ),
      ).toEqual({ documentCount: 1, documents: [{ id: 2 }] });
      for (const operation of ["updateMany", "deleteMany"]) {
        const filter = { paid: false };
        expect(
          (
            await run(
              await publish(
                operation,
                operation === "deleteMany"
                  ? filter
                  : { filter, set: { paid: true } },
                { limit: "1" },
              ),
            )
          ).status,
        ).toBe("failed");
      }
      expect(await action("count", { paid: false })).toEqual({ count: 2 });
      expect(
        await action("updateOne", {
          filter: { id: 1 },
          set: { "order.shipped": true },
        }),
      ).toMatchObject({ modifiedCount: 1 });
      expect(
        await action("updateMany", {
          filter: { paid: false },
          set: { paid: true },
        }),
      ).toMatchObject({ modifiedCount: 2 });
      expect(
        await action("upsert", { filter: { id: 4 }, set: { paid: false } }),
      ).toMatchObject({ upsertedCount: 1 });
      expect(
        await action("aggregate", [
          { $match: { paid: true } },
          { $group: { _id: null, total: { $sum: "$id" } } },
        ]),
      ).toEqual({ documentCount: 1, documents: [{ _id: null, total: 6 }] });
      expect(await action("deleteOne", { id: 4 })).toEqual({ deletedCount: 1 });
      expect(await action("deleteMany", { paid: true })).toEqual({
        deletedCount: 3,
      });
      for (const filter of [{}, { $where: "forbidden" }])
        expect((await run(await publish("deleteMany", filter))).status).toBe(
          "failed",
        );
      async function activate(event: string, filter = "{}") {
        const draft = await post(
          "workflows",
          {
            name: `Watch ${event}`,
            nodes: [
              {
                id: "watch",
                label: "Watch",
                kind: "mongodbTrigger",
                x: 0,
                y: 0,
                config: {
                  ...initialConfig("mongodbTrigger"),

                  credentialId: id,
                  collection: "orders",
                  event,
                  filter,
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
            mongodb: true,
            postgres: true,
            activeVersionId: null,
          },
          400,
        );
        const enable = () =>
          post(`${path}/webhook`, {
            revision: pub.revision,
            action: "activate",
            mongodb: true,
            activeVersionId: null,
          });
        expect((await enable()).subscription.provider).toBe("mongodb");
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
          "UPDATE trigger_subscriptions SET next_at=to_timestamp(0) WHERE provider='mongodb'",
        );
      const orders = await activate("insert", '{"paid":true}');
      await due();
      await poll();
      expect(await orders.count()).toBe(0);
      const checkpoint = async () =>
        (
          await db.query(
            "SELECT cursor FROM trigger_subscriptions WHERE provider='mongodb'",
          )
        )[0].cursor;
      const before = await checkpoint();
      // A downgrade must never discard a live checkpoint.
      const migration = db.migrations.find(
        (m) => m.constructor.name === "StreamSubscriptions1797760000000",
      );
      if (!migration) throw Error("Missing stream migration");
      const runner = db.createQueryRunner();
      await runner.startTransaction();
      try {
        await expect(migration.down(runner)).rejects.toMatchObject({
          code: "23514",
        });
      } finally {
        await runner.rollbackTransaction();
        await runner.release();
      }
      expect(await checkpoint()).toBe(before);
      await action("insertMany", [
        { id: 2, paid: false },
        { id: 3, paid: true },
      ]);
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
          provider: "mongodb",
          type: "insert",
          data: { fullDocument: { id: 3, paid: true } },
        },
      });
      expect(await checkpoint()).not.toBe(before);
      await db.query(
        "UPDATE trigger_subscriptions SET cursor=$1 WHERE provider='mongodb'",
        [before],
      );
      await due();
      await poll();
      expect(await orders.count()).toBe(1);
      // Force the event insert to fail after the run insert. Both must roll back.
      const prior = await checkpoint();
      await action("insertOne", { id: 12, paid: true });
      await db.query(
        "ALTER TABLE integration_events ADD CONSTRAINT simulate_failure CHECK(provider<>'mongodb') NOT VALID",
      );
      await due();
      await expect(poll()).rejects.toThrow();
      expect(await orders.count()).toBe(1);
      expect(await checkpoint()).toBe(prior);
      await db.query(
        "ALTER TABLE integration_events DROP CONSTRAINT simulate_failure",
      );
      await due();
      await poll();
      expect(await orders.count()).toBe(2);
      await action(
        "insertMany",
        Array.from({ length: 51 }, (_, i) => ({ id: 100 + i, paid: true })),
        { limit: "60" },
      );
      await due();
      await poll();
      expect(await orders.count()).toBe(52);
      await due();
      await poll();
      expect(await orders.count()).toBe(53);
      await orders.disable();
      const updates = await activate("update");
      await action("updateOne", { filter: { id: 3 }, set: { paid: false } });
      await due();
      await poll();
      expect(await updates.count()).toBe(1);
      await updates.disable();
      const deletes = await activate("delete");
      await action("deleteOne", { id: 3 });
      await due();
      await poll();
      expect(await deletes.count()).toBe(1);
      await db.query(
        "UPDATE trigger_subscriptions SET cursor='invalid' WHERE provider='mongodb'",
      );
      await due();
      await expect(poll()).rejects.toThrow();
      expect(
        (
          await db.query(
            "SELECT next_at,failures FROM trigger_subscriptions WHERE provider='mongodb'",
          )
        )[0],
      ).toMatchObject({ next_at: null, failures: 1 });
      await deletes.disable();

      process.env.WORKFLOW_MONGODB_TARGETS =
        process.env.WORKFLOW_MONGODB_TARGETS.replace(
          '"allowWrites":true',
          '"allowWrites":false',
        );
      expect((await run(await publish("insertOne", first))).status).toBe(
        "failed",
      );
      const query = await publish("count", {});
      const revoked = await activate("insert");
      const saved = await checkpoint();
      await post(`credentials/${id}/revoke`, { revision: 1 });
      await due();
      await expect(poll()).rejects.toThrow();
      expect(await checkpoint()).toBe(saved);
      await revoked.disable();
      await post(`${target}/test`, {}, 400);
      expect((await run(query)).status).toBe("failed");
    } finally {
      await app.close();
      if (previous === undefined) delete process.env.WORKFLOW_MONGODB_TARGETS;
      else process.env.WORKFLOW_MONGODB_TARGETS = previous;
    }
  },
  60000,
);
