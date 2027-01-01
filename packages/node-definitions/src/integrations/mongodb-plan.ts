import type { Json } from "@workflow/types";
import { checkJson, invalid, object } from "../core/validation";

type Doc = Record<string, Json>;
export const mongoOperations = {
  insertOne: "Insert one",
  insertMany: "Insert many",
  updateOne: "Update one",
  updateMany: "Update many",
  upsert: "Upsert",
  deleteOne: "Delete one",
  deleteMany: "Delete many",
  find: "Find",
  findOne: "Find one",
};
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
function document(value: unknown, update = false) {
  const data = doc(value);
  for (const [key, item] of Object.entries(data)) {
    field(key);
    if (update ? key.split(".")[0] === "_id" : key.includes("."))
      invalid("Invalid document key.");
    validateNested(item);
  }
  return data;
}
function validateNested(item: Json) {
  if (Array.isArray(item)) item.forEach(validateNested);
  else if (object(item)) document(item);
}
function writeFilter(value: unknown) {
  const where = filter(value);
  if (!Object.values(where).some((v) => v !== null && typeof v !== "object"))
    invalid("Writes require a non-null equality field.");
  return where;
}
export function mongodbPlan(c: Record<string, string>, value: Json) {
  checkJson(value);
  if (new TextEncoder().encode(JSON.stringify(value)).length > 60000)
    invalid("MongoDB input exceeds 60000 bytes.");
  const options = mongoOptions(c);
  const { operation, limit } = options;
  const insert: Doc[] = [];
  let set: Doc = {},
    where: Doc = {};
  switch (operation) {
    case "insertOne":
    case "insertMany": {
      const rows = operation === "insertOne" ? [value] : value;
      if (!Array.isArray(rows) || !rows.length || rows.length > limit)
        invalid("Provide documents within the write limit.");
      for (const row of rows) {
        const entry = document(row);
        if (!Object.keys(entry).length) invalid("Enter a non-empty document.");
        insert.push(entry);
      }
      break;
    }
    case "updateOne":
    case "updateMany":
    case "upsert": {
      const data = doc(value);
      if (Object.keys(data).length !== 2)
        invalid("Supply filter and set objects.");
      where = writeFilter(data.filter);
      set = document(data.set, true);
      if (!Object.keys(set).length) invalid("Provide fields to set.");
      break;
    }
    case "deleteOne":
    case "deleteMany":
      where = writeFilter(value);
      break;
    default:
      where = filter(value);
  }
  return { ...options, filter: where, insert, set };
}
export type MongodbPlan = ReturnType<typeof mongodbPlan>;
