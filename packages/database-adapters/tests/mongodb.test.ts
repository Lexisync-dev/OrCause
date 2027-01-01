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

import { fieldPaths } from "../src/mongodb/catalog";

test("metadata excludes values and unsafe paths", () => {
  const fields = new Set<string>();
  fieldPaths({ user: { email: "hidden" }, constructor: 1, $bad: 1 }, fields);
  expect([...fields]).toEqual(["user", "user.email"]);
});

import { readStream } from "../src/mongodb/stream";

test("stream guards reject pipeline injection before opening a client", async () => {
  for (const filter of [
    { $where: "x" },
    { "fullDocument.name": { $gt: "x" } },
    { operationType: "delete" },
  ]) {
    await expect(
      readStream(
        "",
        { event: "insert", collection: "orders", filter },
        null,
        new AbortController().signal,
        () => null,
      ),
    ).rejects.toThrow("Invalid change filter");
  }
});
