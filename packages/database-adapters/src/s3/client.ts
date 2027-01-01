import {
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import type { Json } from "@workflow/contracts";
import { z } from "zod";
import { type Driver, profile, profileId } from "../core/connector";

const path = z
  .string()
  .min(1)
  .max(1024)
  .refine(
    (v) =>
      !v.split("/").some((p) => p === ".." || p === ".") &&
      !v.includes("\\") &&
      Buffer.byteLength(v) <= 1024,
  );
const schema = z.strictObject({
  id: profileId,
  accessKeyId: z.string().regex(/^[A-Z0-9]{16,32}$/),
  region: z.string().regex(/^[a-z]{2}-[a-z]+-\d$/),
  bucket: z.string().regex(/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/),
  prefix: path.refine((p) => p.endsWith("/")),
  queue: z
    .strictObject({
      account: z.string().regex(/^[0-9]{12}$/),
      name: z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/),
    })
    .optional(),
  allowWrites: z.boolean().default(false),
});
export function s3Profile(secret: string) {
  const { target, password } = profile(
    process.env.WORKFLOW_S3_TARGETS,
    schema,
    secret,
  );
  return {
    target,
    config: {
      region: target.region,
      maxAttempts: 1,
      credentials: {
        accessKeyId: target.accessKeyId,
        secretAccessKey: password,
      },
    },
  };
}
export function storage(endpoint?: string): Driver {
  return {
    validate: s3Profile,
    async test(secret, signal) {
      await this.run(secret, "list", { limit: 1 }, signal);
    },
    async run(secret, op, input, signal): Promise<Json> {
      const { target: t, config } = s3Profile(secret);
      const client = new S3Client({
        ...config,
        endpoint: endpoint ?? "https://s3." + t.region + ".amazonaws.com",
        forcePathStyle: true,
      });
      const Bucket = t.bucket;
      const options = { abortSignal: signal };
      try {
        signal.throwIfAborted();
        if (op === "list") {
          const Prefix = path.parse(input.prefix ?? t.prefix);
          if (!Prefix.startsWith(t.prefix)) throw Error();
          const page = await client.send(
            new ListObjectsV2Command({
              Bucket,
              Prefix,
              MaxKeys: z
                .int()
                .min(1)
                .max(40)
                .parse(input.limit ?? 20),
              ContinuationToken: z
                .string()
                .max(2048)
                .optional()
                .parse(input.token === "" ? undefined : input.token),
            }),
            options,
          );
          return {
            objects: (page.Contents ?? []).map((o) => ({
              key: o.Key ?? null,
              bytes: o.Size ?? null,
              modified: o.LastModified?.toISOString() ?? null,
            })),
            token: page.NextContinuationToken ?? null,
          };
        }
        const Key = path.parse(input.key);
        if (!Key.startsWith(t.prefix)) throw Error();
        const object = { Bucket, Key };
        if (op === "put" && t.allowWrites) {
          const text = z.string().parse(input.text);
          if (Buffer.byteLength(text) > 48000) throw Error();
          const result = await client.send(
            new PutObjectCommand({
              ...object,
              Body: Buffer.from(text),
              ContentType: "text/plain; charset=utf-8",
            }),
            options,
          );
          return {
            key: Key,
            etag: result.ETag ?? null,
            version: result.VersionId ?? null,
          };
        }
        if (op === "head") {
          const meta = await client.send(
            new HeadObjectCommand(object),
            options,
          );
          return {
            key: Key,
            bytes: meta.ContentLength ?? null,
            type: meta.ContentType ?? null,
            etag: meta.ETag ?? null,
            modified: meta.LastModified?.toISOString() ?? null,
          };
        }
        if (op !== "get") throw Error();
        const result = await client.send(new GetObjectCommand(object), options);
        if (
          !result.Body ||
          result.ContentLength === undefined ||
          result.ContentLength > 48000
        )
          throw Error();
        const bytes = await result.Body.transformToByteArray();
        return {
          key: Key,
          text: new TextDecoder("utf8", { fatal: true }).decode(bytes),
          etag: result.ETag ?? null,
        };
      } finally {
        client.destroy();
      }
    },
  };
}
export const s3 = storage();
