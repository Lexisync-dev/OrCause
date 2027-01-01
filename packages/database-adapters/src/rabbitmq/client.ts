import { type ChannelModel, connect } from "amqplib";
import { z } from "zod";
import {
  type Driver,
  hostname,
  profile,
  profileId,
  tlsMode,
} from "../core/connector";

const destination = z.string().regex(/^[a-zA-Z0-9_-][a-zA-Z0-9._-]{0,126}$/);
const schema = z.strictObject({
  id: profileId,
  host: hostname,
  user: profileId,
  port: z.int().min(1).max(65535).optional(),
  tls: tlsMode,
  vhost: z.string().min(1).max(128).default("/"),
  queues: z.array(destination).max(50),
  allowConsume: z.boolean().default(false),
  allowPublish: z.boolean().default(false),
});
export function rabbitProfile(secret: string) {
  return profile(process.env.WORKFLOW_RABBITMQ_TARGETS, schema, secret);
}
export async function rabbitConnection(secret: string, signal: AbortSignal) {
  const { target: t, password } = rabbitProfile(secret);
  const secure = t.tls === "verify-full";
  signal.throwIfAborted();
  const client = await connect(
    {
      protocol: secure ? "amqps" : "amqp",
      hostname: t.host,
      username: t.user,
      password,
      vhost: t.vhost,
      port: t.port ?? (secure ? 5671 : 5672),
      heartbeat: 10,
    },
    { timeout: 4000, rejectUnauthorized: true, servername: t.host },
  );
  client.on("error", () => {});
  const abort = () => void closeRabbit(client);
  signal.addEventListener("abort", abort, { once: true });
  client.once("close", () => signal.removeEventListener("abort", abort));
  if (signal.aborted) {
    abort();
    signal.throwIfAborted();
  }
  return client;
}
export async function closeRabbit(client: ChannelModel) {
  await client.close().catch(() => {});
}
export const rabbitmq: Driver = {
  validate: rabbitProfile,
  async test(secret, signal) {
    await closeRabbit(await rabbitConnection(secret, signal));
  },
  async run(
    secret,
    op,
    input,
    signal,
  ): Promise<import("@workflow/contracts").Json> {
    const { target: t } = rabbitProfile(secret);
    const queue = destination.parse(input.queue);
    if (!t.queues.includes(queue)) throw Error();
    const client = await rabbitConnection(secret, signal);
    try {
      const ch = await client.createConfirmChannel();
      ch.on("error", () => {});
      signal.throwIfAborted();
      if (op === "inspect") {
        const { messageCount, consumerCount } = await ch.checkQueue(queue);
        return { queue, messageCount, consumerCount };
      }
      if (!t.allowPublish || op !== "publish") throw Error();
      const messageId = z
        .string()
        .regex(/^[a-zA-Z0-9:._-]{1,128}$/)
        .parse(input.messageId);
      const bytes = Buffer.from(JSON.stringify(input.message));
      if (bytes.length > 48000) throw Error();
      let returned = false;
      ch.on("return", () => {
        returned = true;
      });
      ch.sendToQueue(queue, bytes, {
        messageId,
        mandatory: true,
        persistent: true,
        contentType: "application/json",
      });
      await ch.waitForConfirms();
      if (returned) throw Error();
      return { queue, messageId, confirmed: true };
    } finally {
      await closeRabbit(client);
    }
  },
};
