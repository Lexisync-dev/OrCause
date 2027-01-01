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

import { accessFor, runRedis } from "../src/redis/run";

test("Redis commands default to write permission and never share publish or scan permission", () => {
  expect(accessFor({ op: "get", key: "k" })).toBe("read");
  expect(accessFor({ op: "pop", key: "k" })).toBe("write");
  expect(accessFor({ op: "publish", key: "k", value: "v" })).toBe("publish");
  expect(accessFor({ op: "scan", key: "", cursor: "0", limit: 10 })).toBe(
    "scan",
  );
});
const port = Number(process.env.REDIS_ADAPTER_FIXTURE_PORT);
test.skipIf(!port)(
  "isolated Redis commands enforce permissions, scope and output shapes",
  async () => {
    const old = process.env.WORKFLOW_REDIS_TARGETS;
    process.env.WORKFLOW_REDIS_TARGETS = JSON.stringify([
      {
        ...profile,
        user: "default",
        host: "127.0.0.1",
        port,
        tls: "disable",
        allowScan: true,
        allowSubscribe: true,
        allowPublish: true,
        allowWrites: true,
      },
      {
        ...profile,
        id: "read",
        user: "default",
        host: "127.0.0.1",
        port,
        tls: "disable",
      },
    ]);
    const password = process.env.REDIS_ADAPTER_FIXTURE_PASSWORD;
    const key = "k";
    const run = async (op: string, args = {}) =>
      (
        await runRedis(`example:${password}`, {
          op,
          key,
          ...args,
        } as Parameters<typeof runRedis>[1])
      ).result;
    try {
      await expect(
        runRedis(`read:${password}`, { op: "delete", key }),
      ).rejects.toThrow();
      expect(await run("set", { value: "2", ttl: 300 })).toBe("OK");
      expect(await run("get")).toBe("2");
      expect(await run("exists")).toBe(true);
      expect(await run("increment", { amount: 3 })).toBe(5);
      expect(await run("decrement", { amount: 2 })).toBe(3);
      expect(await run("expire", { ttl: 100 })).toBe(1);
      expect(await run("ttl")).toBeGreaterThan(0);
      expect(await run("scan", { cursor: "0", limit: 100 })).toMatchObject({
        keys: [key],
      });
      expect(await run("delete")).toBe(1);
      expect(await run("push", { value: "a" })).toBe(1);
      expect(await run("range", { offset: 0, limit: 5 })).toEqual(["a"]);
      expect(await run("pop")).toBe("a");
      expect(await run("hashSet", { field: "a", value: "b" })).toBe(1);
      expect(await run("hashGet", { field: "a" })).toBe("b");
      expect(await run("hashGetAll")).toEqual({ a: "b" });
      expect(await run("hashDelete", { field: "a" })).toBe(1);
      expect(await run("add", { value: "x" })).toBe(1);
      expect(await run("members")).toEqual(["x"]);
      expect(await run("remove", { value: "x" })).toBe(1);
      expect(await run("sortedAdd", { value: "x", score: 4 })).toBe(1);
      expect(await run("sortedRange", { offset: 0, limit: 1 })).toEqual(["x"]);
      expect(await run("sortedRemove", { value: "x" })).toBe(1);
      expect(await run("publish", { value: "notice" })).toBe(0);
      const id = await run("streamAdd", { fields: ["message", "hello"] });
      expect(await run("streamRead", { limit: 5, after: "0-0" })).toEqual([
        { id, fields: [{ name: "message", value: "hello" }] },
      ]);
      expect(await run("streamRead", { limit: 5, after: id })).toEqual([]);
      await expect(
        runRedis(`read:${password}`, { op: "publish", key, value: "notice" }),
      ).rejects.toThrow();
      const source = {
        subscriptionId: "orders",
        cursor: null as string | null,
        config: { event: "entry", key },
        signal: AbortSignal.timeout(8000),
      };
      source.cursor = (await redisSource(`example:${password}`, source)).cursor;
      expect((await redisSource(`example:${password}`, source)).events).toEqual(
        [],
      );
      await run("streamAdd", { fields: ["name", "value"] });
      const batch = await redisSource(`example:${password}`, source);
      expect(batch.events.length).toBe(1);
      expect(await redisSource(`example:${password}`, source)).toEqual(batch);
      await run("delete");
      await expect(
        redisSource(`example:${password}`, source),
      ).rejects.toBeInstanceOf(SourceLost);
      source.config.event = "message";
      source.cursor = null;
      source.cursor = (await redisSource(`example:${password}`, source)).cursor;
      await redisSource(`example:${password}`, source);
      expect(await run("publish", { value: "ping" })).toBe(1);
      await Bun.sleep(30);
      const messages = await redisSource(`example:${password}`, source);
      expect(messages.events[0]?.body.value).toBe("ping");
      expect(await redisSource(`example:${password}`, source)).toEqual(
        messages,
      );
      source.cursor = messages.cursor;
      expect((await redisSource(`example:${password}`, source)).events).toEqual(
        [],
      );
    } finally {
      if (old === undefined) delete process.env.WORKFLOW_REDIS_TARGETS;
      else process.env.WORKFLOW_REDIS_TARGETS = old;
    }
  },
);

import { redisSource, SourceLost } from "../src";
