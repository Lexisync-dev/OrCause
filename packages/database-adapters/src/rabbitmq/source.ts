import { createHash, randomUUID } from "node:crypto";
import { type SourceBatch, SourceLost, type SourceQuery } from "../core/source";
import { closeRabbit, rabbitConnection, rabbitProfile } from "./client";
export async function rabbitmqSource(
  secret: string,
  q: SourceQuery,
): Promise<SourceBatch> {
  const { target: t } = rabbitProfile(secret);
  const queue = q.config.key;
  if (
    !t.allowConsume ||
    !t.queues.includes(queue) ||
    q.config.event !== "message"
  )
    throw Error();
  const source = createHash("sha256")
    .update(
      JSON.stringify([
        t.host,
        t.port ?? (t.tls === "disable" ? 5672 : 5671),
        t.vhost,
        queue,
      ]),
    )
    .digest("hex");
  if (q.cursor && !q.cursor.startsWith(source + ":")) throw new SourceLost();
  const client = await rabbitConnection(secret, q.signal);
  let deferred = false;
  try {
    const channel = await client.createChannel();
    channel.on("error", () => {});
    if (!q.cursor) {
      await channel.checkQueue(queue);
      return { cursor: `${source}:start`, events: [] };
    }
    const delivery = await channel.get(queue, { noAck: false });
    if (!delivery) return { cursor: q.cursor, events: [] };
    const messageId = delivery.properties.messageId;
    if (
      typeof messageId !== "string" ||
      !messageId ||
      messageId.length > 128 ||
      delivery.content.length > 48000
    )
      throw Error();
    const message = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(delivery.content),
    );
    const id = createHash("sha256")
      .update(JSON.stringify([source, messageId]))
      .digest("hex");
    q.signal.throwIfAborted();
    deferred = true;
    return {
      cursor: `${source}:${randomUUID()}`,
      events: [{ id, type: "message", body: { queue, messageId, message } }],
      async settle(committed) {
        try {
          if (committed && !q.signal.aborted) {
            channel.ack(delivery);
            await channel.close();
          }
        } finally {
          await closeRabbit(client);
        }
      },
    };
  } finally {
    if (!deferred) await closeRabbit(client);
  }
}
