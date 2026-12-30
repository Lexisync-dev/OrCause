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
