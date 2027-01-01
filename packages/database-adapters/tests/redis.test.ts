import { expect, test } from "bun:test";
import { redisTarget } from "../src/redis/target";

const profile = {
  host: "cache",
  user: "reader",
  prefix: "orders:",
  id: "example",
};
const read = (override = {}) =>
  redisTarget("example:fixture", {
    REDIS_HOST: "broker",
    WORKFLOW_REDIS_TARGETS: JSON.stringify([{ ...profile, ...override }]),
  });
test("external profiles isolate queue hosts, key prefixes and permissions", () => {
  expect(read()).toMatchObject({
    tls: "verify-full",
    allowWrites: false,
    allowPublish: false,
    allowScan: false,
  });
  for (const bad of [
    { host: "broker" },
    { host: "redis." },
    { prefix: "*" },
    { prefix: "" },
    { tls: "disable" },
    { db: 1 },
  ])
    expect(() => read(bad)).toThrow();
});
