import { createHash, randomUUID } from "node:crypto";
import {
  DeleteMessageCommand,
  GetQueueAttributesCommand,
  ReceiveMessageCommand,
  SQSClient,
} from "@aws-sdk/client-sqs";
import { z } from "zod";
import { type SourceBatch, SourceLost, type SourceQuery } from "../core/source";
import { s3Profile } from "./client";

const records = z
  .array(
    z.object({
      eventSource: z.literal("aws:s3"),
      awsRegion: z.string(),
      eventName: z.string(),
      eventTime: z.string(),
      s3: z.object({
        bucket: z.object({ name: z.string() }),
        object: z.object({
          key: z.string(),
          size: z.int().nonnegative().optional(),
          versionId: z.string().optional().nullable(),
          sequencer: z.string().regex(/^[a-f0-9]+$/i),
        }),
      }),
    }),
  )
  .min(1)
  .max(50);
function hash(parts: string[]) {
  return createHash("sha256").update(JSON.stringify(parts)).digest("hex");
}
export async function s3Source(
  secret: string,
  q: SourceQuery,
  fixture?: string,
): Promise<SourceBatch> {
  const { target: t, config } = s3Profile(secret);
  const { event, key } = q.config;
  if (
    !t.queue ||
    key !== t.queue.name ||
    !["created", "removed"].includes(event)
  )
    throw Error();
  const endpoint = fixture ?? "https://sqs." + t.region + ".amazonaws.com";
  const QueueUrl = [endpoint, t.queue.account, key].join("/");
  const identity = hash([QueueUrl, t.bucket, t.prefix, event]);
  if (q.cursor !== null && !q.cursor.startsWith(identity + ":"))
    throw new SourceLost();
  const client = new SQSClient({
    ...config,
    endpoint,
    useQueueUrlAsEndpoint: false,
  });
  const options = { abortSignal: q.signal };
  let held = false;
  try {
    if (q.cursor === null) {
      const attributes = await client.send(
        new GetQueueAttributesCommand({
          QueueUrl,
          AttributeNames: ["QueueArn"],
        }),
        options,
      );
      if (
        attributes.Attributes?.QueueArn !==
        ["arn:aws:sqs", t.region, t.queue.account, key].join(":")
      )
        throw Error();
      return { cursor: identity + ":start", events: [] };
    }
    const { Messages } = await client.send(
      new ReceiveMessageCommand({
        QueueUrl,
        MaxNumberOfMessages: 1,
        VisibilityTimeout: 60,
        WaitTimeSeconds: 1,
      }),
      options,
    );
    const m = Messages?.[0];
    if (!m) return { cursor: q.cursor, events: [] };
    if (!m.ReceiptHandle || !m.Body || Buffer.byteLength(m.Body) > 128000)
      throw Error();
    const payload = JSON.parse(m.Body);
    const events =
      payload.Event === "s3:TestEvent" && payload.Bucket === t.bucket
        ? []
        : records.parse(payload.Records).map((record) => {
            const o = record.s3.object;
            const key = decodeURIComponent(o.key.replaceAll("+", " "));
            if (
              record.awsRegion !== t.region ||
              record.s3.bucket.name !== t.bucket ||
              !key.startsWith(t.prefix) ||
              !record.eventName.startsWith(
                event === "created" ? "ObjectCreated:" : "ObjectRemoved:",
              )
            )
              throw Error();
            return {
              id: hash([
                t.region,
                t.bucket,
                key,
                record.eventName,
                o.versionId ?? "",
                o.sequencer,
              ]),
              type: event,
              body: {
                bucket: t.bucket,
                key,
                size: o.size ?? null,
                version: o.versionId ?? null,
                sequencer: o.sequencer,
                event: record.eventName,
                time: record.eventTime,
              },
            };
          });
    held = true;
    return {
      cursor: identity + ":" + randomUUID(),
      events,
      async settle(committed) {
        try {
          if (committed && !q.signal.aborted)
            await client.send(
              new DeleteMessageCommand({
                QueueUrl,
                ReceiptHandle: m.ReceiptHandle,
              }),
              { abortSignal: AbortSignal.timeout(3000) },
            );
        } finally {
          client.destroy();
        }
      },
    };
  } finally {
    if (!held) client.destroy();
  }
}
