import type { RedisCatalog, RedisDiscovery } from "@workflow/contracts";
import { withRedis } from "./connection";
import { redisTarget } from "./target";
export function discoverRedis(
  secret: string,
  query: RedisDiscovery,
): Promise<RedisCatalog> {
  const { allowWrites, allowPublish, allowScan } = redisTarget(secret);
  return withRedis(secret, "read", async (client, prefix) => {
    if ((await client.ping()) !== "PONG") throw Error();
    const capabilities = { allowWrites, allowPublish, allowScan };
    if (!query.key) return capabilities;
    const key = prefix + query.key;
    const type = await client.type(key);
    if (
      !["none", "string", "list", "set", "zset", "hash", "stream"].includes(
        type,
      )
    )
      throw Error();
    return { ...capabilities, type, ttl: await client.ttl(key) };
  });
}
