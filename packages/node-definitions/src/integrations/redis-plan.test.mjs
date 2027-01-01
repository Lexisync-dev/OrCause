import { expect, test } from "bun:test";
import { redisExamples, redisPlan } from "./redis-plan";

test("Redis templates compile and only accept operation-specific input", () => {
  for (const [operation, input] of Object.entries(redisExamples)) {
    expect(redisPlan({ operation }, input).op).toBe(operation);
    expect(() =>
      redisPlan({ operation }, { ...input, command: "FLUSHALL" }),
    ).toThrow();
  }
  for (const [operation, input] of [
    ["eval", {}],
    ["scan", { cursor: "-1" }],
    ["get", { key: "*" }],
    ["expire", { key: "k", ttl: 0 }],
    ["streamAdd", { key: "k", fields: {} }],
    ["range", { key: "k", limit: 101 }],
  ]) {
    expect(() => redisPlan({ operation }, input)).toThrow();
  }
});
