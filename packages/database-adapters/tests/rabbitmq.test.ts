import { expect, test } from "bun:test";
import { runConnector, testConnection } from "../src/connectors";
import { closeRabbit, rabbitConnection } from "../src/rabbitmq/client";

const port = Number(process.env.RABBIT_FIXTURE_PORT);
test.skipIf(!port)(
  "RabbitMQ routes confirmed messages, rejects unapproved and unroutable queues",
  async () => {
    process.env.WORKFLOW_RABBITMQ_TARGETS = JSON.stringify([
      {
        id: "test",
        host: "127.0.0.1",
        user: "fixture",
        port,
        tls: "disable",
        queues: ["orders", "missing"],
        allowPublish: true,
      },
    ]);
    const secret = `test:${process.env.RABBITMQ_DEFAULT_PASS}`;
    const client = await rabbitConnection(secret, AbortSignal.timeout(10000));
    try {
      const channel = await client.createChannel();
      await channel.assertQueue("orders");
      expect(await testConnection("rabbitmq", secret)).toEqual({
        connected: true,
      });
      const send = (queue: string) =>
        runConnector("rabbitmq", secret, "publish", {
          queue,
          message: { id: 42 },
          messageId: "order-42",
        });
      await expect(send("forbidden")).rejects.toThrow();
      await expect(send("missing")).rejects.toThrow();
      expect(await send("orders")).toMatchObject({ confirmed: true });
      expect(
        await runConnector("rabbitmq", secret, "inspect", { queue: "orders" }),
      ).toMatchObject({ messageCount: 1 });
    } finally {
      await closeRabbit(client);
    }
  },
  15000,
);
