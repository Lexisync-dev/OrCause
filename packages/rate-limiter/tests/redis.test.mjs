import { expect, test } from "bun:test";
import { bucketKey, createRedisLimiter } from "../src";

test.skipIf(process.env.TEST_REDIS !== "1")(
  "atomic windows across independent connections, denied requests spend no quota and cooldowns never shrink",
  async () => {
    const a = createRedisLimiter(),
      b = createRedisLimiter();
    const rule = () => ({
      scope: "resource",
      key: bucketKey([crypto.randomUUID()]),
      window: { limit: 3, ms: 6000 },
    });
    const one = rule(),
      two = rule();
    const take = (client, ...rules) =>
      client.acquire({ provider: "http", rules });
    try {
      const results = await Promise.all(
        Array.from({ length: 40 }, (_, i) => take(i % 2 ? a : b, one)),
      );
      expect(results.filter((x) => x.allowed)).toHaveLength(3);
      for (let i = 0; i < 5; i++)
        expect((await take(a, two, one)).allowed).toBe(false);
      expect((await take(b, two)).allowed).toBe(true);
      await a.cool(two, 5000);
      a.close();
      await b.cool(two, 10);
      expect((await take(a, two)).retryAfterMs).toBeGreaterThan(1000);
      const short = { ...rule(), window: { limit: 1, ms: 60 } };
      await take(b, short);
      expect((await take(a, short)).allowed).toBe(false);
      await Bun.sleep(90);
      expect((await take(a, short)).allowed).toBe(true);
    } finally {
      a.close();
      b.close();
    }
  },
);
