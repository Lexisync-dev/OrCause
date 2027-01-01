import { expect, test } from "bun:test";
import { mysqlTarget } from "../src";

const profile = { id: "orders", host: "db", database: "sales", user: "reader" };
test("MySQL profiles default to verified TLS and restricted access", () => {
  const parse = (opts = {}) =>
    mysqlTarget("orders:fixture:password", {
      WORKFLOW_MYSQL_TARGETS: JSON.stringify([{ ...profile, ...opts }]),
    });
  expect(parse()).toMatchObject({
    port: 3306,
    tls: "verify-full",
    allowWrites: false,
    allowQuery: false,
    password: "fixture:password",
  });
  for (const opts of [
    { user: "root" },
    { host: "127.0.0.1" },
    { serverPublicKey: "bad" },
    { database: "sys" },
    { id: "other" },
    { tls: "disable" },
    { password: "embedded" },
  ])
    expect(() => parse(opts)).toThrow();
});
test("profiles require explicit opt-ins before getting a connection", async () => {
  const { withMysql } = await import("../src");
  const before = process.env.WORKFLOW_MYSQL_TARGETS;
  try {
    process.env.WORKFLOW_MYSQL_TARGETS = JSON.stringify([profile]);
    for (const mode of ["query", "write"])
      await expect(withMysql("orders:test", mode, () => {})).rejects.toThrow(
        "Operation disabled",
      );
  } finally {
    if (before === undefined) delete process.env.WORKFLOW_MYSQL_TARGETS;
    else process.env.WORKFLOW_MYSQL_TARGETS = before;
  }
});
test("MySQL catalog requires a table for polling", async () => {
  const { MysqlDiscoverySchema } = await import("@workflow/contracts");
  expect(
    MysqlDiscoverySchema.safeParse({
      schema: "sales",
      table: "orders",
      polling: true,
    }).success,
  ).toBe(true);
  for (const bad of [{ table: "x" }, { schema: "x.y" }, { polling: true }])
    expect(MysqlDiscoverySchema.safeParse(bad).success).toBe(false);
});
