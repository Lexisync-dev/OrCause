import "reflect-metadata";
import { expect, test } from "bun:test";
import { join } from "node:path";
import {
  CanvasAnnotations1797500000000,
  Credentials1797510000000,
  Debug1797610000000,
  DurableWait1797550000000,
  databaseOptions,
  ErrorHandlers1797560000000,
  findWorkflow,
  HumanApprovals1797650000000,
  InitialWorkflows1797434000000,
  LoopBatches1797540000000,
  NodeAttemptEntity,
  Playground1797470000000,
  RunBreakpoints1797580000000,
  RunReruns1797490000000,
  RunRetries1797480000000,
  RunTransitions1797456000000,
  Schedules1797530000000,
  Step1797590000000,
  SubWorkflows1797630000000,
  Templates1797600000000,
  WebhookCallbacks1797640000000,
  Webhooks1797520000000,
  WorkerLeases1797460000000,
  WorkflowEntity,
  WorkflowGraph1797438000000,
  WorkflowOrganization1797570000000,
  WorkspaceEntity,
} from "@workflow/database";
import { DataSource } from "typeorm";
import { useTestDatabase } from "./fixtures/database";
import { insertWorkflow } from "./fixtures/historical-graph";

useTestDatabase();
test("legacy prompts become drafts, published graphs preserve run history", async () => {
  const ds = await new DataSource({
    ...databaseOptions(),
    migrationsRun: false,
  }).initialize();
  const runner = ds.createQueryRunner();
  try {
    await runner.startTransaction();
    await runner.query("CREATE SCHEMA migration_test");
    await runner.query("SET LOCAL search_path = migration_test");
    await new InitialWorkflows1797434000000().up(runner);
    const sql = (file: string) =>
      Bun.file(join(__dirname, "../../docs/database", file)).text();
    await runner.query(await sql("fixture.sql"));
    await new WorkflowGraph1797438000000().up(runner);
    await new Playground1797470000000().up(runner);
    await new RunRetries1797480000000().up(runner);
    await new RunReruns1797490000000().up(runner);
    const annotations = new CanvasAnnotations1797500000000();
    await annotations.up(runner);
    expect(
      await runner.query(
        "SELECT id FROM workflow_versions WHERE annotations <> '[]'::jsonb",
      ),
    ).toEqual([]);
    await annotations.down(runner);
    const credentials = new Credentials1797510000000();
    await credentials.up(runner);
    await credentials.down(runner);
    await credentials.up(runner);
    const webhooks = new Webhooks1797520000000();
    await webhooks.up(runner);
    await webhooks.down(runner);
    await webhooks.up(runner);
    const loops = new LoopBatches1797540000000();
    await loops.up(runner);
    await loops.down(runner);
    await loops.up(runner);
    const schedules = new Schedules1797530000000();
    await schedules.up(runner);
    await schedules.down(runner);
    await schedules.up(runner);
    await annotations.up(runner);
    await runner.query(await sql("check.sql"));
    const migration = new RunTransitions1797456000000();
    await migration.up(runner);
    expect(
      await runner.query("SELECT * FROM workflow_run_transitions"),
    ).toEqual([]);
    await migration.down(runner);
    await migration.up(runner);
    const leases = new WorkerLeases1797460000000();
    await leases.up(runner);
    expect(
      await runner.query(
        "SELECT worker_token,lease_until,recovery_count FROM workflow_runs",
      ),
    ).toEqual([{ worker_token: null, lease_until: null, recovery_count: 0 }]);
    await leases.down(runner);
    await leases.up(runner);
    const waits = new DurableWait1797550000000();
    await waits.up(runner);
    await waits.down(runner);
    await waits.up(runner);
    const organization = new WorkflowOrganization1797570000000();
    await organization.up(runner);
    await organization.down(runner);
    await organization.up(runner);
    const handlers = new ErrorHandlers1797560000000();
    await handlers.up(runner);
    await handlers.down(runner);
    await handlers.up(runner);
    const breakpoints = new RunBreakpoints1797580000000();
    await breakpoints.up(runner);
    await breakpoints.down(runner);
    await breakpoints.up(runner);
    const step = new Step1797590000000();
    await step.up(runner);
    await step.down(runner);
    await step.up(runner);
    const templates = new Templates1797600000000();
    await templates.up(runner);
    await templates.down(runner);
    await templates.up(runner);
    const debug = new Debug1797610000000();
    await debug.up(runner);
    await debug.down(runner);
    await debug.up(runner);
    const children = new SubWorkflows1797630000000();
    await children.up(runner);
    await children.down(runner);
    await children.up(runner);
    const callbacks = new WebhookCallbacks1797640000000();
    await callbacks.up(runner);
    await callbacks.down(runner);
    await callbacks.up(runner);
    const approvals = new HumanApprovals1797650000000();
    await approvals.up(runner);
    await approvals.down(runner);
    await approvals.up(runner);
    const attempts = await runner.manager.find(NodeAttemptEntity, {
      relations: { run: { version: true }, node: true },
      order: { attempt: "ASC" },
    });
    expect(attempts.map((a) => a.status)).toEqual(["failed", "succeeded"]);
    expect(attempts[0].node.versionId).toEqual(attempts[0].run.version.id);
    expect(attempts[0].run.version.published).toBe(true);
  } finally {
    if (runner.isTransactionActive) await runner.rollbackTransaction();
    await runner.release();
    await ds.destroy();
  }
});

test("workflow lookup excludes other workspaces", async () => {
  const ds = await new DataSource(databaseOptions()).initialize();
  const runner = ds.createQueryRunner();
  try {
    await runner.startTransaction();
    const manager = runner.manager;
    const now = new Date().toISOString();
    const input = {
      id: crypto.randomUUID(),
      name: "Imported",
      description: "",
      steps: ["a", "b"],
      createdAt: now,
      updatedAt: now,
    };
    expect(await insertWorkflow(manager, input)).toBe(true);
    expect(await insertWorkflow(manager, input)).toBe(false);
    await manager.update(WorkflowEntity, input.id, { isPlayground: true });
    expect(await findWorkflow(manager, input.id, false)).toBeTruthy();
    const space = await manager.save(WorkspaceEntity, { name: "Private" });
    await manager.update(WorkflowEntity, input.id, { workspaceId: space.id });
    expect(await findWorkflow(manager, input.id, false)).toBeNull();
  } finally {
    if (runner.isTransactionActive) await runner.rollbackTransaction();
    await runner.release();
    await ds.destroy();
  }
});

test("documented schema inspection matches the fully migrated database", async () => {
  const ds = await new DataSource(databaseOptions()).initialize();
  try {
    expect(await ds.showMigrations()).toBe(false);
    const sql = await Bun.file(
      join(__dirname, "../../docs/database/schema.sql"),
    ).text();
    const [columns, constraints, indexes, triggers] = await Promise.all(
      sql
        .split(";")
        .filter((s) => s.trim())
        .map((statement) => ds.query(statement)),
    );
    const actual = new Set(
      columns.map(
        (c: { table_name: string; column_name: string }) =>
          `${c.table_name}.${c.column_name}`,
      ),
    );
    for (const entity of ds.entityMetadatas) {
      for (const column of entity.columns)
        expect(actual.has(`${entity.tableName}.${column.databaseName}`)).toBe(
          true,
        );
    }
    expect(actual.has("reused_node_outputs.source_run_id")).toBe(true);
    expect(
      constraints.map((c: { constraint_name: string }) => c.constraint_name),
    ).toContain("retry_pair");
    const names = indexes.map((i: { indexname: string }) => i.indexname);
    for (const index of [
      "one_draft",
      "one_active_retry",
      "pending_runs",
      "pending_occurrences",
      "due_schedules",
      "due_trigger_polls",
      "trigger_event_sources",
      "github_hooks_due",
      "github_hooks_trigger",
      "pending_integration_events",
      "due_waits",
      "pending_error_runs",
      "one_child_per_call",
      "pending_child_runs",
      "waiting_on_child",
      "expiring_worker_runs",
      "run_transition_history",
    ])
      expect(names).toContain(index);
    expect(
      new Set(triggers.map((t: { trigger_name: string }) => t.trigger_name)),
    ).toEqual(
      new Set([
        "guard_nodes",
        "guard_edges",
        "guard_version",
        "guard_annotations",
      ]),
    );
  } finally {
    await ds.destroy();
  }
});

test("Google OAuth migration rejects mismatched grants and protects rollback", async () => {
  const db = await new DataSource(databaseOptions()).initialize();
  const runner = db.createQueryRunner();
  try {
    await runner.startTransaction();
    const migration = db.migrations.find(
      (m) => m.constructor.name === "GoogleOAuth1797720000000",
    );
    if (!migration) throw Error("Missing Google OAuth migration");
    await migration.down(runner);
    await migration.up(runner);
    const workspace = await runner.manager.save(WorkspaceEntity, {
      name: "OAuth fixture",
    });
    async function rejected(op: () => Promise<unknown>, message: string) {
      await runner.query("SAVEPOINT fixture");
      await expect(op()).rejects.toThrow(message);
      await runner.query("ROLLBACK TO SAVEPOINT fixture");
    }
    const insert = (oauth: unknown) =>
      runner.query(
        "INSERT INTO credentials (id,workspace_id,name,kind,revoked_at,oauth) VALUES ($1,$2,'fixture','googleOAuth',now(),$3)",
        [crypto.randomUUID(), workspace.id, oauth],
      );
    await rejected(() => insert(null), "credentials_oauth_provider");
    await rejected(
      () => insert({ provider: "github", subject: "123" }),
      "credentials_oauth_provider",
    );
    await insert({ provider: "google", subject: "123" });
    await rejected(() => migration.down(runner), "prevent rollback");
  } finally {
    if (runner.isTransactionActive) await runner.rollbackTransaction();
    await runner.release();
    await db.destroy();
  }
});

test("PostgreSQL credentials protect rollback even after revocation", async () => {
  const db = await new DataSource(databaseOptions()).initialize();
  const runner = db.createQueryRunner();
  try {
    await runner.startTransaction();
    const migration = db.migrations.find(
      (m) => m.constructor.name === "PostgresCredential1797730000000",
    );
    if (!migration) throw Error("Missing PostgreSQL credential migration");
    await migration.down(runner);
    await migration.up(runner);
    const workspace = await runner.manager.save(WorkspaceEntity, {
      name: "PostgreSQL fixture",
    });
    await runner.query(
      "INSERT INTO credentials (id,workspace_id,name,kind,revoked_at) VALUES ($1,$2,'fixture','postgres',now())",
      [crypto.randomUUID(), workspace.id],
    );
    await expect(migration.down(runner)).rejects.toThrow(
      "credentials_kind_check",
    );
  } finally {
    if (runner.isTransactionActive) await runner.rollbackTransaction();
    await runner.release();
    await db.destroy();
  }
});

test("MySQL credentials protect rollback even after revocation", async () => {
  const db = await new DataSource(databaseOptions()).initialize();
  const runner = db.createQueryRunner();
  try {
    await runner.startTransaction();
    const migration = db.migrations.find(
      (m) => m.constructor.name === "MysqlCredential1797740000000",
    );
    if (!migration) throw Error("Missing MySQL credential migration");
    await migration.down(runner);
    await migration.up(runner);
    const workspace = await runner.manager.save(WorkspaceEntity, {
      name: "MySQL fixture",
    });
    await runner.query(
      "INSERT INTO credentials (id,workspace_id,name,kind,revoked_at) VALUES ($1,$2,'fixture','mysql',now())",
      [crypto.randomUUID(), workspace.id],
    );
    await expect(migration.down(runner)).rejects.toThrow(
      "credentials_kind_check",
    );
  } finally {
    if (runner.isTransactionActive) await runner.rollbackTransaction();
    await runner.release();
    await db.destroy();
  }
});

test("MongoDB credentials protect rollback even after revocation", async () => {
  const db = await new DataSource(databaseOptions()).initialize();
  const runner = db.createQueryRunner();
  try {
    await runner.startTransaction();
    const migration = db.migrations.find(
      (m) => m.constructor.name === "MongodbCredential1797750000000",
    );
    if (!migration) throw Error("Missing MongoDB credential migration");
    await migration.down(runner);
    await migration.up(runner);
    const workspace = await runner.manager.save(WorkspaceEntity, {
      name: "MongoDB fixture",
    });
    await runner.query(
      "INSERT INTO credentials (id,workspace_id,name,kind,revoked_at) VALUES ($1,$2,'fixture','mongodb',now())",
      [crypto.randomUUID(), workspace.id],
    );
    await expect(migration.down(runner)).rejects.toThrow(
      "credentials_kind_check",
    );
  } finally {
    if (runner.isTransactionActive) await runner.rollbackTransaction();
    await runner.release();
    await db.destroy();
  }
});

test("Redis credentials protect rollback even after revocation", async () => {
  const db = await new DataSource(databaseOptions()).initialize();
  const runner = db.createQueryRunner();
  try {
    await runner.startTransaction();
    const migration = db.migrations.find(
      (m) => m.constructor.name === "RedisCredential1797770000000",
    );
    if (!migration) throw Error("Missing Redis credential migration");
    await migration.down(runner);
    await migration.up(runner);
    const workspace = await runner.manager.save(WorkspaceEntity, {
      name: "Redis fixture",
    });
    await runner.query(
      "INSERT INTO credentials (id,workspace_id,name,kind,revoked_at) VALUES ($1,$2,'fixture','redis',now())",
      [crypto.randomUUID(), workspace.id],
    );
    await expect(migration.down(runner)).rejects.toThrow(
      "credentials_kind_check",
    );
  } finally {
    if (runner.isTransactionActive) await runner.rollbackTransaction();
    await runner.release();
    await db.destroy();
  }
});

test("Rabbitmq credentials protect rollback even after revocation", async () => {
  const db = await new DataSource(databaseOptions()).initialize();
  const runner = db.createQueryRunner();
  try {
    await runner.startTransaction();
    const migration = db.migrations.find(
      (m) => m.constructor.name === "RabbitmqCredential1797780000000",
    );
    if (!migration) throw Error("Missing Redis credential migration");
    await migration.down(runner);
    await migration.up(runner);
    const workspace = await runner.manager.save(WorkspaceEntity, {
      name: "Redis fixture",
    });
    await runner.query(
      "INSERT INTO credentials (id,workspace_id,name,kind,revoked_at) VALUES ($1,$2,'fixture','rabbitmq',now())",
      [crypto.randomUUID(), workspace.id],
    );
    await expect(migration.down(runner)).rejects.toThrow(
      "credentials_kind_check",
    );
  } finally {
    if (runner.isTransactionActive) await runner.rollbackTransaction();
    await runner.release();
    await db.destroy();
  }
});

test("Kafka credentials protect rollback even after revocation", async () => {
  const db = await new DataSource(databaseOptions()).initialize();
  const runner = db.createQueryRunner();
  try {
    await runner.startTransaction();
    const migration = db.migrations.find(
      (m) => m.constructor.name === "KafkaCredential1797790000000",
    );
    if (!migration) throw Error("Missing Redis credential migration");
    await migration.down(runner);
    await migration.up(runner);
    const workspace = await runner.manager.save(WorkspaceEntity, {
      name: "Redis fixture",
    });
    await runner.query(
      "INSERT INTO credentials (id,workspace_id,name,kind,revoked_at) VALUES ($1,$2,'fixture','kafka',now())",
      [crypto.randomUUID(), workspace.id],
    );
    await expect(migration.down(runner)).rejects.toThrow(
      "credentials_kind_check",
    );
  } finally {
    if (runner.isTransactionActive) await runner.rollbackTransaction();
    await runner.release();
    await db.destroy();
  }
});

test("S3 credentials protect rollback even after revocation", async () => {
  const db = await new DataSource(databaseOptions()).initialize();
  const runner = db.createQueryRunner();
  try {
    await runner.startTransaction();
    const migration = db.migrations.find(
      (m) => m.constructor.name === "S3Credential1797800000000",
    );
    if (!migration) throw Error("Missing Redis credential migration");
    await migration.down(runner);
    await migration.up(runner);
    const workspace = await runner.manager.save(WorkspaceEntity, {
      name: "Redis fixture",
    });
    await runner.query(
      "INSERT INTO credentials (id,workspace_id,name,kind,revoked_at) VALUES ($1,$2,'fixture','s3',now())",
      [crypto.randomUUID(), workspace.id],
    );
    await expect(migration.down(runner)).rejects.toThrow(
      "credentials_kind_check",
    );
  } finally {
    if (runner.isTransactionActive) await runner.rollbackTransaction();
    await runner.release();
    await db.destroy();
  }
});

test("Discord credentials protect rollback even after revocation", async () => {
  const db = await new DataSource(databaseOptions()).initialize();
  const runner = db.createQueryRunner();
  try {
    await runner.startTransaction();
    const migration = db.migrations.find(
      (m) => m.constructor.name === "DiscordCredential1797810000000",
    );
    if (!migration) throw Error("Missing Redis credential migration");
    await migration.down(runner);
    await migration.up(runner);
    const workspace = await runner.manager.save(WorkspaceEntity, {
      name: "Redis fixture",
    });
    await runner.query(
      "INSERT INTO credentials (id,workspace_id,name,kind,revoked_at) VALUES ($1,$2,'fixture','discord',now())",
      [crypto.randomUUID(), workspace.id],
    );
    await expect(migration.down(runner)).rejects.toThrow(
      "credentials_kind_check",
    );
  } finally {
    if (runner.isTransactionActive) await runner.rollbackTransaction();
    await runner.release();
    await db.destroy();
  }
});

test("Telegram credentials protect rollback even after revocation", async () => {
  const db = await new DataSource(databaseOptions()).initialize();
  const runner = db.createQueryRunner();
  try {
    await runner.startTransaction();
    const migration = db.migrations.find(
      (m) => m.constructor.name === "TelegramCredential1797820000000",
    );
    if (!migration) throw Error("Missing Redis credential migration");
    await migration.down(runner);
    await migration.up(runner);
    const workspace = await runner.manager.save(WorkspaceEntity, {
      name: "Redis fixture",
    });
    await runner.query(
      "INSERT INTO credentials (id,workspace_id,name,kind,revoked_at) VALUES ($1,$2,'fixture','telegram',now())",
      [crypto.randomUUID(), workspace.id],
    );
    await expect(migration.down(runner)).rejects.toThrow(
      "credentials_kind_check",
    );
  } finally {
    if (runner.isTransactionActive) await runner.rollbackTransaction();
    await runner.release();
    await db.destroy();
  }
});
