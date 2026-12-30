import { randomUUID } from "node:crypto";
import { redisConnection } from "@workflow/config";
import { Redis } from "ioredis";
import { duration, type Limiter, validate } from "./policy";

// Each rule has a cooldown key followed by a sliding-window sorted set.
// Inspect every rule before recording anything. TIME avoids worker clock skew.
const acquireScript = `
local t=redis.call('TIME')
local now=t[1]*1000+math.floor(t[2]/1000)
local delay,blocked=0,0
for i=1,#KEYS,2 do
 local wait=redis.call('PTTL',KEYS[i])
 local limit,ms=tonumber(ARGV[i]),tonumber(ARGV[i+1])
 if limit>0 then
  local key=KEYS[i+1]
  redis.call('ZREMRANGEBYSCORE',key,'-inf',now-ms)
  local n=redis.call('ZCARD',key)
  if n>=limit then
   local oldest=redis.call('ZRANGE',key,n-limit,n-limit,'WITHSCORES')
   wait=math.max(wait,oldest[2]+ms-now)
  end
 end
 if wait>delay then delay,blocked=wait,(i+1)/2 end
end
if delay==0 then
 for i=1,#KEYS,2 do
  if tonumber(ARGV[i])>0 then
   redis.call('ZADD',KEYS[i+1],now,ARGV[#ARGV])
   redis.call('PEXPIRE',KEYS[i+1],ARGV[i+1])
  end
 end
end
return {delay,blocked}
`;
const coolScript = `
if redis.call('PTTL',KEYS[1])<tonumber(ARGV[1]) then
 redis.call('SET',KEYS[1],'1','PX',ARGV[1])
end
return 1`;

export function createRedisLimiter(): Limiter & { close(): void } {
  let client: Redis | undefined;
  function connection() {
    if (!client || client.status === "end") {
      client = new Redis({
        ...redisConnection(),
        retryStrategy: () => null,
        maxRetriesPerRequest: 0,
        commandTimeout: 1500,
        connectTimeout: 1200,
      });
      // Report errors through the operation, never include driver data in logs.
      client.on("error", () => {});
    }
    return client;
  }
  return {
    close() {
      client?.disconnect();
      client = undefined;
    },
    async acquire(policy) {
      validate(policy);
      const keys = policy.rules.flatMap(({ key }) => [key, `${key}:hits`]);
      const args = policy.rules.flatMap(({ window }) => [
        window?.limit ?? 0,
        window?.ms ?? 0,
      ]);
      const [delay, index] = (await connection().eval(
        acquireScript,
        keys.length,
        ...keys,
        ...args,
        randomUUID(),
      )) as [number, number];
      if (delay === 0) return { allowed: true };
      return {
        allowed: false,
        scope: policy.rules[index - 1].scope,
        retryAfterMs: duration(delay),
      };
    },
    async cool(rule, ms) {
      validate({ provider: "http", rules: [rule] });
      await connection().eval(coolScript, 1, rule.key, duration(ms));
    },
  };
}
