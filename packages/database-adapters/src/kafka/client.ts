import type { Json } from "@workflow/contracts";
import { Kafka, logLevel, Partitioners } from "kafkajs";
import { z } from "zod";
import {
  type Driver,
  hostname,
  profile,
  profileId,
  tlsMode,
} from "../core/connector";

const topicName = z.string().regex(/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]{0,126}$/);
const schema = z.strictObject({
  id: profileId,
  host: hostname,
  port: z.int().min(1).max(65535).default(9093),
  topics: z.array(topicName).min(1).max(50),
  user: profileId,
  tls: tlsMode,
  mechanism: z
    .enum(["plain", "scram-sha-256", "scram-sha-512", "none"])
    .default("scram-sha-512"),
  allowConsume: z.boolean().default(false),
  allowPublish: z.boolean().default(false),
});
export function kafkaProfile(secret: string) {
  const p = profile(process.env.WORKFLOW_KAFKA_TARGETS, schema, secret);
  if (
    p.target.mechanism === "none" &&
    (process.env.WORKFLOW_ENV !== "local" || p.target.tls !== "disable")
  )
    throw Error();
  return p;
}
export function cluster(secret: string, name: string) {
  const { target: t, password } = kafkaProfile(secret);
  const topic = topicName.parse(name);
  if (!t.topics.includes(topic)) throw Error("Unapproved topic");
  const kafka = new Kafka({
    clientId: "orcause",
    brokers: [`${t.host}:${t.port}`],
    ssl: t.tls === "verify-full",
    sasl:
      t.mechanism === "none"
        ? undefined
        : ({
            mechanism: t.mechanism,
            username: t.user,
            password,
          } as import("kafkajs").SASLOptions),
    logLevel: logLevel.NOTHING,
    connectionTimeout: 3000,
    requestTimeout: 4000,
    retry: { retries: 3 },
  });
  return { kafka, topic, target: t };
}
export async function offsets(
  secret: string,
  name: string,
  signal: AbortSignal,
) {
  const { kafka, topic } = cluster(secret, name);
  const admin = kafka.admin({ retry: { retries: 0 } });
  try {
    signal.throwIfAborted();
    await admin.connect();
    signal.throwIfAborted();
    if (!(await admin.listTopics()).includes(topic)) throw Error();
    return (await admin.fetchTopicOffsets(topic)).map(
      ({ partition, low, high }) => ({ partition, low, high }),
    );
  } finally {
    await admin.disconnect();
  }
}
export const kafka: Driver = {
  validate: kafkaProfile,
  async test(secret, signal) {
    await offsets(secret, kafkaProfile(secret).target.topics[0], signal);
  },
  async run(secret, op, input, signal): Promise<Json> {
    const { kafka, topic, target } = cluster(secret, String(input.topic));
    if (op === "offsets") return offsets(secret, topic, signal);
    if (op !== "publish" || !target.allowPublish) throw Error();
    const key = z.string().min(1).max(256).parse(input.key);
    const value = JSON.stringify(input.message);
    if (Buffer.byteLength(value) > 48000) throw Error();
    const producer = kafka.producer({
      allowAutoTopicCreation: false,
      createPartitioner: Partitioners.DefaultPartitioner,
      retry: { retries: 0 },
    });
    try {
      await producer.connect();
      signal.throwIfAborted();
      const [record] = await producer.send({
        topic,
        messages: [{ key, value }],
        acks: -1,
        timeout: 4000,
      });
      if (!record || record.errorCode) throw Error();
      return {
        topic,
        partition: record.partition,
        offset: record.baseOffset ?? null,
      };
    } finally {
      await producer.disconnect();
    }
  },
};
