import { codeMessages as messages } from "@workflow/errors";
import {
  type CodeMode,
  isCodeMode,
  type Json,
  maxCodeBytes,
} from "@workflow/types";

export type Job = { version: 1; mode: CodeMode; source: string; input: Json };
export type Failure = keyof typeof messages;
export type Result = { ok: true; value: Json } | { ok: false; code: Failure };
export const failure = (code: Failure): Result => ({ ok: false, code });
export const maxValueBytes = 256 * 1024;
export const maxRequestBytes = 384 * 1024;
export const bytes = (s: string) => new TextEncoder().encode(s).byteLength;
const validText = (s: string) => !/[\0\uD800-\uDFFF]/u.test(s);
function json(v: unknown, level = 0): v is Json {
  if (level > 12) return false;
  if (v === null || typeof v === "boolean") return true;
  if (typeof v === "number") return Number.isFinite(v);
  if (typeof v === "string") return validText(v);
  if (typeof v !== "object") return false;
  if (Array.isArray(v)) return v.every((item) => json(item, level + 1));
  return (
    Object.getPrototypeOf(v) === Object.prototype &&
    Object.entries(v).every(
      ([key, value]) => validText(key) && json(value, level + 1),
    )
  );
}
export function validValue(v: unknown): v is Json {
  return json(v) && bytes(JSON.stringify(v)) <= maxValueBytes;
}
function validItems(input: unknown) {
  if (!Array.isArray(input) || input.length > 1000) return false;
  const seen = new Set<number>();
  for (const item of input) {
    if (
      !item ||
      typeof item !== "object" ||
      Array.isArray(item) ||
      Object.keys(item).length !== 2 ||
      !Object.hasOwn(item, "json") ||
      !Number.isInteger(item.index) ||
      item.index < 0 ||
      item.index >= 1000 ||
      seen.has(item.index)
    )
      return false;
    seen.add(item.index);
  }
  return true;
}
export function validJob(v: unknown): v is Job {
  if (!v || typeof v !== "object" || Array.isArray(v)) return false;
  const job = v as Partial<Job>;
  return (
    Object.keys(job).length === 4 &&
    job.version === 1 &&
    isCodeMode(job.mode) &&
    (job.mode === "once" ||
      (job.mode === "each"
        ? validItems(job.input)
        : Array.isArray(job.input) && job.input.length <= 1000)) &&
    typeof job.source === "string" &&
    validText(job.source) &&
    !!job.source.trim() &&
    bytes(job.source) <= maxCodeBytes &&
    validValue(job.input)
  );
}
// Reconstruct the response so extra fields, stack traces and arbitrary errors
// cannot cross the runner boundary.
export function readResult(v: unknown): Result {
  if (v && typeof v === "object" && "ok" in v) {
    if (v.ok === true && "value" in v && validValue(v.value))
      return { ok: true, value: v.value };
    if (
      v.ok === false &&
      "code" in v &&
      typeof v.code === "string" &&
      Object.hasOwn(messages, v.code)
    )
      return failure(v.code as Failure);
  }
  return failure("CODE_UNAVAILABLE");
}
