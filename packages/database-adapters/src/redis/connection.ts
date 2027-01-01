import { createHash } from "node:crypto";
import { Redis } from "ioredis";
import { type RedisTarget, redisTarget } from "./target";

type Slot = { id: string; client: Redis; idle?: ReturnType<typeof setTimeout> };
const pool = new Set<Slot>();
function close(slot: Slot) {
  clearTimeout(slot.idle);
  pool.delete(slot);
  slot.client.disconnect();
}
function take(target: RedisTarget) {
  const id = createHash("sha256").update(JSON.stringify(target)).digest("hex");
  for (const slot of pool) {
    if (slot.id !== id || !slot.idle) continue;
    if (slot.client.status !== "ready") {
      close(slot);
      continue;
    }
    clearTimeout(slot.idle);
    slot.idle = undefined;
    return slot;
  }
  if (pool.size >= 32) {
    const idle = Array.from(pool).find((s) => s.idle);
    if (!idle) throw Error();
    close(idle);
  }
  const client = createRedisClient(target);
  const slot: Slot = { id, client };
  pool.add(slot);
  return slot;
}
export async function withRedis<T>(
  secret: string,
  access: "read" | "write" | "publish" | "scan",
  fn: (client: Redis, prefix: string) => Promise<T>,
  signal?: AbortSignal,
) {
  const abort = AbortSignal.any([
    AbortSignal.timeout(8000),
    ...(signal ? [signal] : []),
  ]);
  let slot: Slot | undefined;
  const cancel = () => {
    if (slot) close(slot);
  };
  try {
    const target = redisTarget(secret);
    if (
      (access === "write" && !target.allowWrites) ||
      (access === "publish" && !target.allowPublish) ||
      (access === "scan" && !target.allowScan)
    )
      throw Error();
    abort.throwIfAborted();
    slot = take(target);
    abort.addEventListener("abort", cancel, { once: true });
    if (slot.client.status === "wait") await slot.client.connect();
    abort.throwIfAborted();
    const result = await fn(slot.client, target.prefix);
    abort.throwIfAborted();
    const current = slot;
    slot.idle = setTimeout(() => close(current), 15000);
    slot.idle.unref();
    return result;
  } catch {
    cancel();
    throw Error("Redis operation failed.");
  } finally {
    abort.removeEventListener("abort", cancel);
  }
}
export function createRedisClient(target: RedisTarget) {
  const { host, port, user, password, tls } = target;
  const client = new Redis({
    host,
    port,
    username: user,
    password,
    lazyConnect: true,
    tls:
      tls === "verify-full"
        ? { servername: host, rejectUnauthorized: true }
        : undefined,
    enableReadyCheck: false,
    enableOfflineQueue: false,
    disableClientInfo: true,
    connectTimeout: 3000,
    commandTimeout: 4000,
    maxRetriesPerRequest: 0,
    retryStrategy: () => null,
    autoResendUnfulfilledCommands: false,
    autoResubscribe: false,
  });
  client.on("error", () => {});
  return client;
}
