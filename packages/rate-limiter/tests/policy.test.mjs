import { expect, test } from "bun:test";
import { bucketKey, duration, validate } from "../src";

test("limits are bounded and a bucket cannot be charged twice", () => {
  const rule = {
    key: bucketKey(["test"]),
    scope: "resource",
    window: { limit: 1, ms: 1000 },
  };
  const check = (...rules) => validate({ provider: "http", rules });
  check(rule);
  for (const bad of [0, -1, Infinity, 1.2, NaN]) {
    expect(() => duration(bad)).toThrow();
    expect(() => check({ ...rule, window: { limit: bad, ms: 1 } })).toThrow();
  }
  expect(() => check(rule, rule)).toThrow();
  expect(() => check()).toThrow();
  expect(() => check({ ...rule, key: "url" })).toThrow();
});
