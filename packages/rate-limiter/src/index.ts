import { createHash } from "node:crypto";
// Keep account identifiers, channel names and approved URLs out of Redis keys.
export function bucketKey(parts: readonly string[]) {
  if (!parts.length || parts.some((part) => !part))
    throw new Error("Missing rate limit identity.");
  return `workflow:quota:v1:${createHash("sha256").update(JSON.stringify(parts)).digest("hex")}`;
}

export * from "./policy";

export * from "./redis";
