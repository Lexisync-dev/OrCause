import { createHash } from "node:crypto";
import { type SourceBatch, SourceLost, type SourceQuery } from "../core/source";
import { cluster, offsets } from "./client";

export async function kafkaSource(
  secret: string,
  q: SourceQuery,
): Promise<SourceBatch> {
  const { target, kafka, topic } = cluster(secret, q.config.key);
  if (!target.allowConsume || q.config.event !== "record") throw Error();
  const source = createHash("sha256")
    .update(JSON.stringify([target.host, target.port, topic]))
    .digest("hex");
  const parts = (await offsets(secret, topic, q.signal)).sort(
    (a, b) => a.partition - b.partition,
  );
  if (
    !parts.length ||
    parts.length > 24 ||
    parts.some((p, i) => p.partition !== i)
  )
    throw new SourceLost();
  if (q.cursor === null)
    return {
      cursor: [source, ...parts.map((p) => p.high)].join(":"),
      events: [],
    };
  const [origin, ...next] = q.cursor.split(":");
  if (
    origin !== source ||
    next.length !== parts.length ||
    parts.some(
      ({ low, high }, i) =>
        !/^\d+$/.test(next[i]) ||
        BigInt(next[i]) < BigInt(low) ||
        BigInt(next[i]) > BigInt(high),
    )
  )
    throw new SourceLost();
  const pending = () =>
    parts.some(({ high }, i) => BigInt(next[i]) < BigInt(high));
  if (!pending()) return { cursor: q.cursor, events: [] };
  const consumer = kafka.consumer({
    groupId: "orcause-" + q.subscriptionId,
    allowAutoTopicCreation: false,
    retry: {
      retries: 3,
      initialRetryTime: 200,
      restartOnFailure: async () => false,
    },
    maxWaitTimeInMs: 200,
    sessionTimeout: 6500,
    heartbeatInterval: 1500,
  });
  const events: SourceBatch["events"] = [];
  const ready = Promise.withResolvers<void>();
  let failed = false;
  const fail = () => {
    failed = true;
    ready.resolve();
  };
  q.signal.addEventListener("abort", fail, { once: true });
  consumer.on(consumer.events.CRASH, fail);
  let positioned = false;
  consumer.on(consumer.events.GROUP_JOIN, () => {
    try {
      for (const [partition, offset] of next.entries())
        consumer.seek({ topic, partition, offset });
      positioned = true;
    } catch {
      fail();
    }
  });
  try {
    await consumer.connect();
    await consumer.subscribe({ topic, fromBeginning: true });
    q.signal.throwIfAborted();
    await consumer.run({
      autoCommit: false,
      eachBatchAutoResolve: false,
      eachBatch: async ({ batch, isStale }) => {
        if (!positioned || events.length || isStale()) return;
        const partition = batch.partition;
        try {
          for (const m of batch.messages) {
            if (BigInt(m.offset) < BigInt(next[partition])) continue;
            if ((m.value?.length ?? 0) > 48000 || (m.key?.length ?? 0) > 512)
              throw Error();
            const message =
              m.value === null
                ? null
                : JSON.parse(
                    new TextDecoder("utf8", { fatal: true }).decode(m.value),
                  );
            events.push({
              id: [source, partition, m.offset].join(":"),
              type: "record",
              body: {
                topic,
                partition,
                offset: m.offset,
                key: m.key?.toString() ?? null,
                message,
              },
            });
            next[partition] = String(BigInt(m.offset) + 1n);
            if (events.length === 50) break;
          }
          if (events.length) ready.resolve();
        } catch {
          fail();
        }
      },
    });
    await ready.promise;
    q.signal.throwIfAborted();
    if (failed) throw Error();
    return { cursor: [source, ...next].join(":"), events, hasMore: pending() };
  } finally {
    q.signal.removeEventListener("abort", fail);
    await consumer.disconnect();
  }
}
