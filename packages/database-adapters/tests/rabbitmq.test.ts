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
        allowConsume: true,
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
      const query = {
        subscriptionId: "test",
        config: { key: "orders", event: "message" },
        cursor: null as string | null,
        signal: AbortSignal.timeout(8000),
      };
      query.cursor = (await rabbitmqSource(secret, query)).cursor;
      const batch = await rabbitmqSource(secret, query);
      expect(batch.events[0].body.messageId).toBe("order-42");
      await batch.settle?.(false);
      const again = await rabbitmqSource(secret, query);
      expect(again.events).toEqual(batch.events);
      await again.settle?.(true);
      expect((await rabbitmqSource(secret, query)).events).toEqual([]);
    } finally {
      await closeRabbit(client);
    }
  },
  15000,
);

import { rabbitmqSource } from "../src/rabbitmq/source";
