import { expect, test } from "bun:test";
import { postgresTarget } from "../src/postgres/postgres-target";

test("only configured external roles and targets are accepted, with TLS by default", () => {
  const entry = {
    id: "sales",
    host: "db.example",
    database: "sales",
    user: "reader",
  };
  const parse = (
    patch = {},
    mode = "production",
    secret = "sales:test:fixture",
  ) =>
    postgresTarget(secret, {
      WORKFLOW_ENV: mode,
      WORKFLOW_POSTGRES_TARGETS: JSON.stringify([{ ...entry, ...patch }]),
    });
  expect(parse()).toMatchObject({
    password: "test:fixture",
    tls: "verify-full",
    allowQuery: false,
    allowWrites: false,
  });
  for (const patch of [
    { database: "workflow" },
    { user: "workflow" },
    { host: "/tmp" },
    { tls: "disable" },
    { password: "invalid" },
  ])
    expect(() => parse(patch)).toThrow();
  expect(parse({ tls: "disable" }, "local").tls).toBe("disable");
  for (const bad of ["unknown:value", "sales:", ":", "sales"])
    expect(() => parse({}, "local", bad)).toThrow();
});

test("writes and custom queries require separate operator opt-ins before connecting", async () => {
  const { withPostgres } = await import("../src/postgres/postgres");
  const before = process.env.WORKFLOW_POSTGRES_TARGETS;
  try {
    process.env.WORKFLOW_POSTGRES_TARGETS = JSON.stringify([
      { id: "sales", host: "db.example", database: "sales", user: "reader" },
    ]);
    for (const mode of ["write", "query"])
      await expect(
        withPostgres("sales:fixture", mode, () => {}),
      ).rejects.toThrow("Operation disabled");
  } finally {
    if (before === undefined) delete process.env.WORKFLOW_POSTGRES_TARGETS;
    else process.env.WORKFLOW_POSTGRES_TARGETS = before;
  }
});

test("catalog accepts only hierarchical metadata requests", async () => {
  const { PostgresDiscoverySchema: s } = await import("@workflow/contracts");
  for (const valid of [
    {},
    { schema: "sales" },
    { schema: "sales", table: "orders" },
  ])
    expect(s.safeParse(valid).success).toBe(true);
  for (const invalid of [
    { table: "orders" },
    { schema: "public.orders" },
    { sql: "SELECT 1" },
  ])
    expect(s.safeParse(invalid).success).toBe(false);
});
