import type { Json, JsonObject } from "@workflow/contracts";
import { z } from "zod";
export interface Driver {
  validate: (secret: string) => void;
  test: (secret: string, signal: AbortSignal) => Promise<void>;
  run: (
    secret: string,
    op: string,
    input: JsonObject,
    signal: AbortSignal,
  ) => Promise<Json>;
}
export const profileId = z.string().regex(/^[a-zA-Z_][a-zA-Z0-9_-]{0,62}$/);
export const hostname = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9.-]{0,252}$/);
export const tlsMode = z
  .enum(["verify-full", "disable"])
  .default("verify-full");
export function profile<T extends { id: string; tls?: string }>(
  raw: string | undefined,
  schema: z.ZodType<T>,
  secret: string,
) {
  const cut = secret.indexOf(":");
  if (cut < 1 || cut === secret.length - 1)
    throw Error("Invalid connector target.");
  return {
    target: approvedTarget(raw, schema, secret.slice(0, cut)),
    password: secret.slice(cut + 1),
  };
}
export function approvedTarget<T extends { id: string; tls?: string }>(
  raw: string | undefined,
  schema: z.ZodType<T>,
  id: string,
) {
  const list = z
    .array(schema)
    .max(32)
    .parse(JSON.parse(raw ?? "[]"));
  const target = list.find((t) => t.id === id);
  if (
    !target ||
    new Set(list.map((t) => t.id)).size !== list.length ||
    (target.tls === "disable" && process.env.WORKFLOW_ENV !== "local")
  )
    throw Error("Invalid connector target.");
  return target;
}
