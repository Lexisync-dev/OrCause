import type { RedisPlan } from "@workflow/contracts";
import type { Redis } from "ioredis";
import { withRedis } from "./connection";
export function accessFor({ op }: RedisPlan) {
  switch (op) {
    case "get":
    case "exists":
    case "ttl":
    case "range":
    case "hashGet":
    case "hashGetAll":
    case "members":
    case "sortedRange":
    case "streamRead":
      return "read";
    case "scan":
      return "scan";
    case "publish":
      return "publish";
    default:
      return "write";
  }
}
async function execute(client: Redis, prefix: string, p: RedisPlan) {
  const key = prefix + p.key;
  switch (p.op) {
    case "get":
      return client.get(key);
    case "set":
      return p.ttl
        ? client.set(key, p.value, "EX", p.ttl)
        : client.set(key, p.value);
    case "exists":
      return (await client.exists(key)) === 1;
    case "delete":
      return client.del(key);
    case "expire":
      return client.expire(key, p.ttl);
    case "ttl":
      return client.ttl(key);
    case "scan": {
      const [cursor, keys] = await client.scan(
        p.cursor,
        "MATCH",
        `${prefix}*`,
        "COUNT",
        p.limit,
      );
      if (keys.length > 500) throw Error();
      return {
        cursor,
        keys: keys
          .filter((k) => k.startsWith(prefix))
          .map((k) => k.slice(prefix.length)),
      };
    }
    case "increment":
      return client.incrby(key, p.amount);
    case "decrement":
      return client.decrby(key, p.amount);
    case "push":
      return client.rpush(key, p.value);
    case "pop":
      return client.lpop(key);
    case "range":
      return client.lrange(key, p.offset, p.offset + p.limit - 1);
    case "hashGet":
      return client.hget(key, p.field);
    case "hashSet":
      return client.hset(key, p.field, p.value);
    case "hashGetAll": {
      if ((await client.hlen(key)) > 100) throw Error();
      const fields = await client.hgetall(key);
      if (Object.keys(fields).length > 100) throw Error();
      return fields;
    }
    case "hashDelete":
      return client.hdel(key, p.field);
    case "add":
      return client.sadd(key, p.value);
    case "remove":
      return client.srem(key, p.value);
    case "members": {
      if ((await client.scard(key)) > 100) throw Error();
      const items = await client.smembers(key);
      if (items.length > 100) throw Error();
      return items;
    }
    case "sortedAdd":
      return client.zadd(key, p.score, p.value);
    case "sortedRemove":
      return client.zrem(key, p.value);
    case "sortedRange":
      return client.zrange(key, p.offset, p.offset + p.limit - 1);
    case "publish":
      return client.publish(key, p.value);
    case "streamAdd":
      return client.xadd(key, "*", ...p.fields);
    case "streamRead": {
      const rows = await client.xrange(
        key,
        `(${p.after}`,
        "+",
        "COUNT",
        p.limit,
      );
      return rows.map(([id, values]) => ({
        id,
        fields: values.flatMap((name, i) =>
          i % 2 ? [] : [{ name, value: values[i + 1] }],
        ),
      }));
    }
    default:
      throw Error("Unsupported operation.");
  }
}
export function runRedis(
  secret: string,
  plan: RedisPlan,
  signal?: AbortSignal,
) {
  return withRedis(
    secret,
    accessFor(plan),
    async (client, prefix) => {
      const result = await execute(client, prefix, plan);
      if (typeof result === "number" && !Number.isSafeInteger(result))
        throw Error();
      const output = { operation: plan.op, result };
      if (Buffer.byteLength(JSON.stringify(output)) > 60000) throw Error();
      return output;
    },
    signal,
  );
}
