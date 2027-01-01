import { expect, test } from "bun:test";
import {
  initialConfig,
  mongoChangeFilter,
  validateNode,
} from "@workflow/node-definitions";

const kind = "mongodbTrigger";
const config = {
  ...initialConfig(kind),
  collection: "orders",
  credentialId: crypto.randomUUID(),
};
test("MongoDB events and scalar filters are validated before publication", () => {
  validateNode({ id: "start", kind, config: initialConfig(kind) }, true);
  for (const event of ["insert", "update", "replace", "delete"])
    validateNode({ id: "start", kind, config: { ...config, event } }, false);
  for (const patch of [
    { collection: "system.users" },
    { credentialId: "" },
    { event: "drop" },
    { filter: '{"$where":"x"}' },
    { filter: '{"x":{"$gt":1}}' },
    { event: "delete", filter: '{"status":"paid"}' },
  ])
    expect(() =>
      validateNode(
        { id: "start", kind, config: { ...config, ...patch } },
        false,
      ),
    ).toThrow();
  expect(
    mongoChangeFilter({ ...config, filter: '{"order.cost":2,"_id":1}' }),
  ).toEqual({ "fullDocument.order.cost": 2, "documentKey._id": 1 });
});

import { mongodbEvents } from "../src/providers/mongodb-events";

test("redelivery ignores mutable lookups but separates namespaces and tokens", () => {
  const event = (origin, identity, total) =>
    mongodbEvents("update", {
      origin,
      changes: [
        {
          identity,
          body: { operationType: "update", fullDocument: { total } },
        },
      ],
      cursor: "position",
      hasMore: false,
    }).events[0];
  const first = event("a", "one", 1);
  expect(event("a", "one", 2).id).toBe(first.id);
  expect(event("b", "one", 1).id).not.toBe(first.id);
  expect(event("a", "two", 1).id).not.toBe(first.id);
  expect(first.id).toMatch(/^[a-f0-9]{64}$/);
});

import { MongoHistoryLost } from "@workflow/credentials";
import { StreamCheckpointError, streamMongodb } from "../src";

test("stream sessions distinguish history loss from transient errors", async () => {
  const ctx = {
    config,
    event: config.event,
    credentialId: config.credentialId,
    cursor: "before",
    signal: new AbortController().signal,
  };
  for (const [error, expected] of [
    [new MongoHistoryLost(), StreamCheckpointError],
    [new Error("private error"), "MongoDB stream unavailable"],
  ]) {
    await expect(
      streamMongodb(
        {
          mongodbStream: async () => {
            throw error;
          },
        },
        ctx,
      ),
    ).rejects.toThrow(expected);
  }
  await expect(streamMongodb({}, { ...ctx, event: "delete" })).rejects.toThrow(
    StreamCheckpointError,
  );
});
