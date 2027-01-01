import { z } from "zod";

const profiles = z
  .array(
    z.strictObject({
      id: z.string().regex(/^[A-Za-z_][A-Za-z0-9_-]{0,62}$/),
      host: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9.-]{0,252}$/),
      port: z.int().min(1).max(65535).default(6379),
      user: z.string().regex(/^[a-zA-Z0-9_.-]{1,64}$/),
      prefix: z.string().regex(/^[a-zA-Z0-9_-][a-zA-Z0-9_:.-]{0,62}:$/),
      tls: z.enum(["verify-full", "disable"]).default("verify-full"),
      allowWrites: z.boolean().default(false),
      allowPublish: z.boolean().default(false),
      allowSubscribe: z.boolean().default(false),
      allowScan: z.boolean().default(false),
    }),
  )
  .max(32);
export function redisTarget(
  secret: string,
  env: NodeJS.ProcessEnv = process.env,
) {
  const i = secret.indexOf(":");
  const list = profiles.parse(JSON.parse(env.WORKFLOW_REDIS_TARGETS ?? "[]"));
  const item = list.find((x) => x.id === secret.slice(0, i));
  if (
    !item ||
    i <= 0 ||
    i === secret.length - 1 ||
    new Set(list.map((x) => x.id)).size !== list.length ||
    (item.tls === "disable" && env.WORKFLOW_ENV !== "local")
  )
    throw Error("Invalid Redis target.");
  const host = item.host.toLowerCase().replace(/\.$/, "");
  const queue = (env.REDIS_HOST ?? "127.0.0.1")
    .toLowerCase()
    .replace(/\.$/, "");
  if (
    item.port === Number(env.REDIS_PORT ?? 6379) &&
    [
      queue,
      "redis",
      "localhost",
      "127.0.0.1",
      "host.containers.internal",
      "host.docker.internal",
    ].includes(host)
  )
    throw Error("Reserved Redis endpoint.");
  return { ...item, password: secret.slice(i + 1) };
}
export type RedisTarget = ReturnType<typeof redisTarget>;
