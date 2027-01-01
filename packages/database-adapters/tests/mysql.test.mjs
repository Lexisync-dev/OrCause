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
    { database: "sys" },
    { id: "other" },
    { tls: "disable" },
    { password: "embedded" },
  ])
    expect(() => parse(opts)).toThrow();
});
