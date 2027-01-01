import { z } from "zod";

const name = z.string().regex(/^[A-Za-z_][A-Za-z0-9_-]{0,62}$/);
const targets = (port: number) =>
  z
    .array(
      z.strictObject({
        id: name,
        host: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9.-]{0,252}$/),
        port: z.int().min(1).max(65535).default(port),
        database: name,
        user: name,
        tls: z.enum(["verify-full", "disable"]).default("verify-full"),
        allowQuery: z.boolean().default(false),
        allowWrites: z.boolean().default(false),
      }),
    )
    .max(32);

export function databaseTarget(
  provider: "postgres" | "mysql",
  secret: string,
  env: NodeJS.ProcessEnv = process.env,
) {
  const split = secret.indexOf(":");
  const id = secret.slice(0, split);
  const pg = provider === "postgres";
  const entries = targets(pg ? 5432 : 3306).parse(
    JSON.parse(
      (pg ? env.WORKFLOW_POSTGRES_TARGETS : env.WORKFLOW_MYSQL_TARGETS) ?? "[]",
    ),
  );
  const target = entries.find((t) => t.id === id);
  if (
    !target ||
    split < 1 ||
    split === secret.length - 1 ||
    new Set(entries.map((t) => t.id)).size !== entries.length ||
    (pg && target.database === (env.POSTGRES_DB || "workflow")) ||
    (pg && target.user === (env.POSTGRES_USER || "workflow")) ||
    (target.tls === "disable" && env.WORKFLOW_ENV !== "local")
  )
    throw Error(pg ? "Invalid PostgreSQL target." : "Invalid MySQL target.");
  return { ...target, password: secret.slice(split + 1) };
}
