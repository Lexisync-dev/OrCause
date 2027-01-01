import { expect, test } from "bun:test";
import { mongodbTarget } from "../src/mongodb/target";

test("MongoDB profiles fail closed", () => {
  const profile = { id: "sales", database: "sales", user: "app", host: "db" };
  const target = (overrides = {}) =>
    mongodbTarget("sales:fake:password", {
      WORKFLOW_MONGODB_TARGETS: JSON.stringify([{ ...profile, ...overrides }]),
    });
  expect(target()).toMatchObject({
    tls: "verify-full",
    port: 27017,
    allowWrites: false,
    password: "fake:password",
  });
  for (const o of [
    { database: "admin" },
    { tls: "disable" },
    { allowQuery: true },
    { host: "host/?tls=false" },
  ])
    expect(() => target(o)).toThrow();
});
