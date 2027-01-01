import { expect, test } from "bun:test";
import { runConnector } from "../src/connectors";
import { cluster } from "../src/kafka/client";
import { kafkaSource } from "../src/kafka/source";

const port = Number(process.env.KAFKA_FIXTURE_PORT);
test.skipIf(!port)(
  "isolated Kafka broker accepts keyed records and reports offsets",
  async () => {
    process.env.WORKFLOW_KAFKA_TARGETS = JSON.stringify([
      {
        id: "test",
        host: "127.0.0.1",
        port,
        user: "fixture",
        tls: "disable",
        mechanism: "none",
        topics: ["orders"],
        allowConsume: true,
        allowPublish: true,
      },
    ]);
    const secret = "test:fixture",
      topic = "orders";
    const { kafka } = cluster(secret, topic);
    const admin = kafka.admin();
    try {
      await admin.connect();
      await admin.createTopics({
        topics: [{ topic, numPartitions: 1, replicationFactor: 1 }],
      });
    } finally {
      await admin.disconnect();
    }
    expect(() => cluster(secret, "other")).toThrow();
    const send = () =>
      runConnector("kafka", secret, "publish", {
        topic,
        key: "42",
        message: { paid: true },
      });
    expect(await send()).toMatchObject({ topic, partition: 0 });
    expect(
      await runConnector("kafka", secret, "offsets", { topic }),
    ).toMatchObject([{ partition: 0, high: "1" }]);
    const read = (cursor: string | null) =>
      kafkaSource(secret, {
        cursor,
        config: { key: topic, event: "record" },
        signal: AbortSignal.timeout(8000),
        subscriptionId: "fixture",
      });
    const start = await read(null);
    await send();
    const batch = await read(start.cursor);
    expect(batch.events).toMatchObject([
      {
        type: "record",
        body: { key: "42", offset: "1", message: { paid: true } },
      },
    ]);
    expect(await read(start.cursor)).toEqual(batch);
    expect((await read(batch.cursor)).events).toEqual([]);
    await expect(read("invalid")).rejects.toThrow();
  },
  30000,
);
