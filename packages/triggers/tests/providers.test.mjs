import { expect, test } from "bun:test";
import {
  integrationTriggers,
  TriggerRegistry,
} from "../src/providers/registry";

const adapter = integrationTriggers.resolve({
  provider: "signed-json",
  event: "created",
});
test("discovery exposes metadata only and validates event names", () => {
  expect(integrationTriggers.list()[0]).not.toHaveProperty("decode");
  expect(() => new TriggerRegistry([adapter, adapter])).toThrow();
  for (const invalid of [
    { ...adapter, mode: "unknown" },
    { ...adapter, decode: undefined },
    { ...adapter, mode: "poll", intervalMs: 10000 },
  ])
    expect(() => new TriggerRegistry([invalid])).toThrow();
  expect(() =>
    integrationTriggers.resolve({ provider: adapter.id, event: "typo" }),
  ).toThrow();
  expect(
    () => new TriggerRegistry([{ ...adapter, mode: "poll", intervalMs: 1 }]),
  ).toThrow();
});
test("signed JSON decodes only the documented event envelope", () => {
  const event = { id: "123", type: "created", body: { order: 1 } };
  expect(
    adapter.decode(Buffer.from(JSON.stringify({ ...event, extra: true }))),
  ).toEqual(event);
  for (const bad of [
    "null",
    "{",
    JSON.stringify({ ...event, id: "" }),
    JSON.stringify({ ...event, body: [] }),
  ])
    expect(() => adapter.decode(Buffer.from(bad))).toThrow();
});

import { retryDelay, validatePage } from "../src/providers/polling";

test("poll pages fail as a unit and backoff is bounded", () => {
  const event = { id: "1", type: "created", body: {} };
  expect(validatePage({ cursor: "next", events: [event] }).events).toEqual([
    event,
  ]);
  for (const events of [[event, {}], Array(51).fill(event)])
    expect(() => validatePage({ cursor: "next", events })).toThrow();
  expect(retryDelay(0)).toBe(15000);
  expect(retryDelay(100)).toBe(3600000);
});
test("stream registry requires a reader and exposes only metadata", () => {
  const spec = {
    id: "test-stream",
    mode: "stream",
    label: "Stream",
    events: ["insert"],
  };
  expect(() => new TriggerRegistry([spec])).toThrow();
  const registry = new TriggerRegistry([{ ...spec, read: async () => {} }]);
  expect(registry.list()).toEqual([spec]);
});
