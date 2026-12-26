import {
  type ExpressionContext,
  ExpressionError,
  evaluateExpression,
  MissingValueError,
  validateMappingSource,
} from "@workflow/expressions";
import type { Json } from "@workflow/types";
import { compatible, dataType, type Transform, transforms } from "./schema";

export * from "./schema";

export type MappingRow = {
  target: string;
  source: string;
  transform: Transform;
  fallback?: string;
};
export type Mapping = { version: 1; each?: string; rows: MappingRow[] };
function fail(message: string): never {
  throw new ExpressionError(message);
}
function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function parse(source: string): unknown {
  try {
    return JSON.parse(source);
  } catch {
    fail("Invalid mapping JSON.");
  }
}
function literal(text: string): Json {
  const value = parse(text);
  if (
    value === null ||
    typeof value === "boolean" ||
    (typeof value === "number" && Number.isFinite(value)) ||
    (typeof value === "string" && !/[\0\uD800-\uDFFF]/u.test(value))
  )
    return value;
  fail("Fallback must be a JSON string, finite number, boolean or null.");
}
const reserved = new Set(["__proto__", "prototype", "constructor"]);
export function readMapping(
  source: string,
  ancestors?: readonly string[],
): Mapping {
  if (typeof source !== "string" || source.length > 16384)
    fail("Use a mapping up to 16384 characters.");
  const plan = parse(source);
  if (
    !record(plan) ||
    plan.version !== 1 ||
    !Array.isArray(plan.rows) ||
    !plan.rows.length ||
    plan.rows.length > 32 ||
    Object.keys(plan).some((k) => !["version", "rows", "each"].includes(k))
  )
    fail("Use 1–32 mapping rows.");
  if (plan.each !== undefined) {
    if (typeof plan.each !== "string") fail("Choose an array path.");
    validateMappingSource(plan.each, ancestors);
  }
  const targets: string[] = [];
  for (const [i, row] of plan.rows.entries()) {
    try {
      if (
        !record(row) ||
        typeof row.target !== "string" ||
        typeof row.source !== "string" ||
        !transforms.some((t) => t === row.transform) ||
        Object.keys(row).some(
          (k) => !["source", "target", "transform", "fallback"].includes(k),
        )
      )
        fail("Choose a source, destination and transformation.");
      const target = row.target;
      const path = target.split(".");
      if (
        path.length > 8 ||
        target.length > 160 ||
        path.some((k) => !/^[a-zA-Z_$][\w$-]*$/.test(k) || reserved.has(k))
      )
        fail("Use a destination like customer.name with up to eight levels.");
      if (
        targets.some(
          (t) =>
            t === target ||
            t.startsWith(`${target}.`) ||
            target.startsWith(`${t}.`),
        )
      )
        fail("Destinations cannot duplicate or contain another destination.");
      targets.push(target);
      validateMappingSource(row.source, ancestors);
      if (row.fallback !== undefined) {
        if (typeof row.fallback !== "string" || row.fallback.length > 512)
          fail("Use a JSON fallback up to 512 characters.");
        literal(row.fallback);
      }
    } catch (e) {
      if (e instanceof ExpressionError) fail(`Row ${i + 1} · ${e.message}`);
      throw e;
    }
  }
  return plan as Mapping;
}

function convert(value: Json, op: Transform): Json {
  if (op === "copy") return value;
  if (!compatible(dataType(value), op))
    fail(
      "Incompatible type for " +
        op +
        ". Change the transformation or use copy.",
    );
  switch (op) {
    case "string":
      return String(value);
    case "number":
      if (String(value).trim() && Number.isFinite(Number(value)))
        return Number(value);
      break;
    case "boolean":
      if (value === true || value === "true") return true;
      if (value === false || value === "false") return false;
      break;
    case "length":
      return Array.isArray(value)
        ? value.length
        : Array.from(String(value)).length;
    case "trim":
      return String(value).trim();
    case "upper":
      return String(value).toUpperCase();
    case "lower":
      return String(value).toLowerCase();
  }
  fail(`Cannot convert this value to ${op}.`);
}

export function evaluateMapping(
  source: string,
  ctx: ExpressionContext,
  ancestors?: readonly string[],
): Json {
  const plan = readMapping(source, ancestors);
  let remaining = 262144;
  function project(context: ExpressionContext, index?: number) {
    const result: Record<string, Json> = {};
    for (const row of plan.rows) {
      try {
        let value: Json;
        try {
          value = evaluateExpression(`{{ ${row.source} }}`, context);
        } catch (e) {
          if (!(e instanceof MissingValueError) || row.fallback === undefined)
            throw e;
          value = null;
        }
        const output =
          value === null && row.fallback !== undefined
            ? literal(row.fallback)
            : convert(value, row.transform);
        remaining -= JSON.stringify(output).length + row.target.length + 4;
        if (remaining < 0) fail("Mapped output is too large.");
        let cursor = result;
        const keys = row.target.split(".");
        for (const key of keys.slice(0, -1)) {
          if (!Object.hasOwn(cursor, key)) cursor[key] = {};
          cursor = cursor[key] as Record<string, Json>;
        }
        cursor[keys[keys.length - 1]] = output;
      } catch (e) {
        if (e instanceof ExpressionError)
          fail(
            (index === undefined ? "" : `Item ${index + 1} · `) +
              row.target +
              " · " +
              e.message,
          );
        throw e;
      }
    }
    return result;
  }
  if (!plan.each) return project(ctx);
  const array = evaluateExpression(`{{ ${plan.each} }}`, ctx);
  if (!Array.isArray(array) || array.length > 500)
    fail("Choose an array with at most 500 items.");
  return array.map((json, index) =>
    project({ json, execution: ctx.execution, node: ctx.node }, index),
  );
}

export function remapSources(source: string, ids: ReadonlyMap<string, string>) {
  const plan = readMapping(source);
  function replace(path: string) {
    return path.replace(
      /^(\$node\[(["']))([\w-]+)(\2\]\.json)/,
      (_match, prefix, _q, id, suffix) => prefix + (ids.get(id) ?? id) + suffix,
    );
  }
  if (plan.each) plan.each = replace(plan.each);
  for (const row of plan.rows) row.source = replace(row.source);
  return JSON.stringify(plan);
}
