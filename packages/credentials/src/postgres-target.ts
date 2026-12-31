import { z } from "zod";

const name = z.string().regex(/^[A-Za-z_][A-Za-z0-9_-]{0,62}$/);
const targets = z
  .array(
    z.strictObject({
      id: name,
      host: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9.-]{0,252}$/),
      port: z.int().min(1).max(65535).default(5432),
      database: name,
      user: name,
      tls: z.enum(["verify-full", "disable"]).default("verify-full"),
      allowQuery: z.boolean().default(false),
      allowWrites: z.boolean().default(false),
    }),
  )
  .max(32);

export function postgresTarget(
  secret: string,
  env: NodeJS.ProcessEnv = process.env,
) {
  const split = secret.indexOf(":");
  const id = secret.slice(0, split);
  const entries = targets.parse(
    JSON.parse(env.WORKFLOW_POSTGRES_TARGETS ?? "[]"),
  );
  const target = entries.find((t) => t.id === id);
  if (
    !target ||
    split < 1 ||
    split === secret.length - 1 ||
    new Set(entries.map((t) => t.id)).size !== entries.length ||
    target.database === (env.POSTGRES_DB || "workflow") ||
    target.user === (env.POSTGRES_USER || "workflow") ||
    (target.tls === "disable" && env.WORKFLOW_ENV !== "local")
  )
    throw Error("Invalid PostgreSQL target.");
  return { ...target, password: secret.slice(split + 1) };
}
