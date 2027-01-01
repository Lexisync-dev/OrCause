import type { Json } from "@workflow/types";
import { checkJson, invalid, object } from "../core/validation";

type Doc = Record<string, Json>;
export const mongoOperations = { find: "Find", findOne: "Find one" };
function field(name: string) {
  const parts = name.split(".");
  if (
    parts.length > 6 ||
    parts.some(
      (k) =>
        !/^[A-Za-z_][A-Za-z0-9_-]{0,62}$/.test(k) ||
        Object.hasOwn(Object.prototype, k) ||
        k === "prototype" ||
        k === "_bsontype",
    )
  )
    invalid("Use simple dotted field names.");
}
function doc(value: unknown): Doc {
  if (!object(value) || Object.keys(value).length > 100)
    invalid("Use a JSON object with up to 100 fields.");
  return value;
}
function scalar(v: Json) {
  if (typeof v === "object" && v !== null)
    invalid("Use scalar comparison values.");
}
function filter(value: unknown) {
  const result = doc(value);
  for (const [key, v] of Object.entries(result)) {
    field(key);
    if (!object(v)) {
      scalar(v);
      continue;
    }
    for (const [op, arg] of Object.entries(v)) {
      if (op === "$in" && Array.isArray(arg) && arg.length <= 100)
        arg.forEach(scalar);
      else if (["$eq", "$ne", "$lt", "$lte", "$gt", "$gte"].includes(op))
        scalar(arg);
      else invalid("Unsupported filter operator.");
    }
  }
  return result;
}
function flags(value: unknown, sort: boolean) {
  const flags: Record<string, 1 | -1 | 0> = {};
  for (const [key, v] of Object.entries(doc(value))) {
    field(key);
    if (v !== 1 && v !== (sort ? -1 : 0))
      invalid("Invalid sort or projection value.");
    flags[key] = v;
  }
  if (
    !sort &&
    new Set(
      Object.entries(flags)
        .filter(([k]) => k !== "_id")
        .map(([, v]) => v),
    ).size > 1
  )
    invalid("Choose either included or excluded fields.");
  return flags;
}
function parseFlags(text: string, sort: boolean) {
  try {
    return flags(JSON.parse(text || "{}"), sort);
  } catch {
    invalid(
      sort
        ? "Use a JSON sort with 1 or -1."
        : "Use a JSON projection with 1 or 0.",
    );
  }
}
export function mongoOptions(c: Record<string, string>) {
  const { collection, operation } = c;
  if (!collection || !/^[A-Za-z_][A-Za-z0-9_-]{0,62}$/.test(collection))
    invalid("Enter a collection name.");
  if (!Object.hasOwn(mongoOperations, operation))
    invalid("Choose a MongoDB operation.");
  const limit = Number(c.limit ?? 50);
  const find = operation === "find" || operation === "findOne";
  const skip = find ? Number(c.offset ?? 0) : 0;
  if (
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 500 ||
    !Number.isInteger(skip) ||
    skip < 0 ||
    skip > 1000000
  )
    invalid("Use a limit of 1–500 and offset of 0–1000000.");
  const sort = find ? (parseFlags(c.sort, true) as Record<string, 1 | -1>) : {};
  if (find && !Object.hasOwn(sort, "_id")) sort._id = 1;
  return {
    collection,
    operation,
    limit: operation === "findOne" ? 1 : limit,
    skip,
    sort,
    projection: find ? parseFlags(c.projection, false) : {},
  };
}
export function mongodbPlan(c: Record<string, string>, value: Json) {
  checkJson(value);
  if (new TextEncoder().encode(JSON.stringify(value)).length > 60000)
    invalid("MongoDB input exceeds 60000 bytes.");
  const options = mongoOptions(c);
  return { ...options, filter: filter(value) };
}
export type MongodbPlan = ReturnType<typeof mongodbPlan>;
