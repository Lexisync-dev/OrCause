import { expect, test } from "bun:test";
import { s3Source } from "../src/s3/source";

test("S3 delivery rejects foreign keys and deletes only after durable admission", async () => {
  const previous = process.env.WORKFLOW_S3_TARGETS;
  const t = {
    id: "sales",
    region: "us-east-1",
    bucket: "demo-data",
    prefix: "orders/",
    accessKeyId: "EXAMPLEFIXTUREID",
    queue: { account: "123456789012", name: "sales" },
  };
  process.env.WORKFLOW_S3_TARGETS = JSON.stringify([t]);
  let deletes = 0;
  let key = "orders%2Fitem+1";
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch(req) {
      const action = req.headers.get("x-amz-target")?.split(".").pop();
      if (action === "GetQueueAttributes")
        return Response.json({
          Attributes: { QueueArn: "arn:aws:sqs:us-east-1:123456789012:sales" },
        });
      if (action === "DeleteMessage") {
        deletes++;
        return Response.json({});
      }
      const record = {
        eventSource: "aws:s3",
        awsRegion: t.region,
        eventName: "ObjectCreated:Put",
        eventTime: "2026-01-01T00:00:00Z",
        s3: {
          bucket: { name: t.bucket },
          object: { key, sequencer: "abc123" },
        },
      };
      const Body = JSON.stringify({ Records: [record] });
      return Response.json({
        Messages: [
          {
            Body,
            MD5OfBody: Bun.MD5.hash(Body, "hex"),
            ReceiptHandle: "fixture",
          },
        ],
      });
    },
  });
  try {
    const read = (cursor: string | null) =>
      s3Source(
        "sales:fixture",
        {
          config: { event: "created", key: "sales" },
          subscriptionId: "a",
          cursor,
          signal: AbortSignal.timeout(3000),
        },
        server.url.origin,
      );
    const { cursor } = await read(null);
    const first = await read(cursor);
    expect(first.events[0].body.key).toBe("orders/item 1");
    await first.settle?.(false);
    expect(deletes).toBe(0);
    const again = await read(cursor);
    expect(again.events).toEqual(first.events);
    await again.settle?.(true);
    expect(deletes).toBe(1);
    key = "foreign";
    await expect(read(cursor)).rejects.toThrow();
    expect(deletes).toBe(1);
  } finally {
    server.stop(true);
    if (previous === undefined) delete process.env.WORKFLOW_S3_TARGETS;
    else process.env.WORKFLOW_S3_TARGETS = previous;
  }
});
