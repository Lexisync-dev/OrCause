import { expect, test } from "bun:test";
import { postgresTarget } from "../src/postgres-target";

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
