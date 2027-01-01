import { createHash, randomUUID } from "node:crypto";
import { type SourceBatch, SourceLost, type SourceQuery } from "../core/source";
import { createRedisClient, withRedis } from "./connection";
import { type RedisTarget, redisTarget } from "./target";

function digest(...parts: string[]) {
  return createHash("sha256").update(JSON.stringify(parts)).digest("hex");
}
type Message = { id: string; value: string };
const listeners = new Map<
  string,
  { close: () => void; buffer: Message[]; renew: () => void; binding: string }
>();
// One scheduler owns the live subscription. A checkpoint confirms the preceding
// batch, so a failed admission retries the same in-memory delivery IDs.
async function messages(
  target: RedisTarget,
  q: SourceQuery,
  origin: string,
  last: string,
) {
  if (!target.allowSubscribe) throw Error();
  const channel = target.prefix + q.config.key;
  const binding = digest(origin, target.user, target.password);
  const id = q.subscriptionId;
  let entry = listeners.get(id);
  if (entry && entry.binding !== binding) {
    entry.close();
    entry = undefined;
  }
  if (!entry) {
    if (listeners.size >= 32) throw Error();
    const client = createRedisClient(target);
    const buffer: Message[] = [];
    let timer: ReturnType<typeof setTimeout>;
    const close = () => {
      clearTimeout(timer);
      if (listeners.get(id)?.close === close) listeners.delete(id);
      client.disconnect();
    };
    const renew = () => {
      clearTimeout(timer);
      timer = setTimeout(close, 60000);
      timer.unref();
    };
    client.once("end", close);
    client.on("message", (name, value) => {
      if (name !== channel) return;
      if (buffer.length >= 200 || Buffer.byteLength(value) > 48000) {
        close();
        return;
      }
      buffer.push({ id: randomUUID(), value });
    });
    q.signal.addEventListener("abort", close, { once: true });
    try {
      await client.connect();
      await client.subscribe(channel);
      q.signal.throwIfAborted();
      if (q.cursor === null) {
        close();
        return { events: [], cursor: `${origin}:start` };
      }
      entry = { buffer, close, renew, binding };
      listeners.set(id, entry);
    } catch {
      close();
      throw Error("Redis subscription unavailable.");
    } finally {
      q.signal.removeEventListener("abort", close);
    }
  }
  entry.renew();
  const index = entry.buffer.findIndex((m) => m.id === last);
  if (index >= 0) entry.buffer.splice(0, index + 1);
  const events = entry.buffer.slice(0, 50).map(({ id, value }) => ({
    id,
    type: "message",
    body: { channel: q.config.key, value },
  }));
  return {
    events,
    cursor: `${origin}:${events.at(-1)?.id ?? last}`,
    hasMore: entry.buffer.length > 50,
  };
}
export async function redisSource(
  secret: string,
  q: SourceQuery,
): Promise<SourceBatch> {
  q.signal.throwIfAborted();
  const target = redisTarget(secret);
  const { key, event } = q.config;
  if (
    !/^[A-Za-z0-9_:./-]{1,256}$/.test(key) ||
    !["entry", "message"].includes(event)
  )
    throw Error();
  const origin = digest(
    target.host,
    String(target.port),
    target.prefix,
    key,
    event,
  );
  if (q.cursor !== null && !q.cursor.startsWith(`${origin}:`))
    throw new SourceLost();
  const last = q.cursor?.slice(origin.length + 1) ?? "0-0";
  if (event === "message") return messages(target, q, origin, last);
  if (!/^[0-9]{1,20}-[0-9]{1,20}$/.test(last)) throw new SourceLost();
  const result = await withRedis(
    secret,
    "read",
    async (client, prefix) => {
      const stream = prefix + key;
      if (!q.cursor) {
        const rows = await client.xrevrange(stream, "+", "-", "COUNT", 1);
        return { cursor: `${origin}:${rows[0]?.[0] ?? "0-0"}`, events: [] };
      }
      // Read the previous item inclusively. A missing item signals deletion or trimming.
      const rows = await client.xrange(stream, last, "+", "COUNT", 51);
      if (last !== "0-0" && rows.shift()?.[0] !== last) return null;
      const events = rows.slice(0, 50).map(([id, values]) => ({
        id: digest(origin, id),
        type: event,
        body: {
          key,
          id,
          fields: values.flatMap((name, i) =>
            i % 2 ? [] : [{ name, value: values[i + 1] }],
          ),
        },
      }));
      return {
        events,
        cursor: `${origin}:${events.at(-1)?.body.id ?? last}`,
        hasMore: events.length === 50,
      };
    },
    q.signal,
  );
  if (!result) throw new SourceLost();
  return result;
}
