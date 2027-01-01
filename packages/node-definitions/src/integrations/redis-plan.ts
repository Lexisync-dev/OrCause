import { invalid, object } from "../core/validation";

export const redisOperations = {
  get: "Get",
  set: "Set",
  exists: "Exists",
  delete: "Delete",
  expire: "Expire",
  ttl: "TTL",
  scan: "Scan keys",
  increment: "Increment",
  decrement: "Decrement",
  push: "List push",
  pop: "List pop",
  range: "List range",
  hashGet: "Hash get",
  hashSet: "Hash set",
  hashGetAll: "Hash get all",
  hashDelete: "Hash delete",
  add: "Set add",
  remove: "Set remove",
  members: "Set members",
  sortedAdd: "Sorted set add",
  sortedRange: "Sorted set range",
  sortedRemove: "Sorted set remove",
  publish: "Publish",
  streamAdd: "Stream add",
  streamRead: "Stream read",
};
export type RedisOperation = keyof typeof redisOperations;
export const redisExamples = {
  get: { key: "order:42" },
  set: { key: "order:42", value: "paid", ttl: 300 },
  exists: { key: "order:42" },
  delete: { key: "order:42" },
  expire: { key: "order:42", ttl: 300 },
  ttl: { key: "order:42" },
  scan: { cursor: "0", limit: 50 },
  increment: { key: "count", amount: 1 },
  decrement: { key: "count", amount: 1 },
  push: { key: "queue", value: "42" },
  pop: { key: "queue" },
  range: { key: "queue", offset: 0, limit: 50 },
  hashGet: { key: "order", field: "status" },
  hashSet: { key: "order", field: "status", value: "paid" },
  hashGetAll: { key: "order" },
  hashDelete: { key: "order", field: "status" },
  add: { key: "paid", value: "42" },
  remove: { key: "paid", value: "42" },
  members: { key: "paid" },
  sortedAdd: { key: "ranking", value: "42", score: 10 },
  sortedRange: { key: "ranking", offset: 0, limit: 50 },
  sortedRemove: { key: "ranking", value: "42" },
  publish: { key: "updates", value: "paid" },
  streamAdd: { key: "events", fields: { status: "paid" } },
  streamRead: { key: "events", after: "0-0", limit: 50 },
} satisfies Record<RedisOperation, Record<string, unknown>>;
function text(value: unknown, max = 8192) {
  if (typeof value !== "string" || value.length > max)
    invalid("Expected a bounded Redis string.");
  return value;
}
function integer(value: unknown, max: number, min = 0) {
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value < min ||
    value > max
  )
    invalid("Redis integer is outside the allowed range.");
  return value;
}
export function redisPlan(config: Record<string, string>, input: unknown) {
  const op = config.operation as RedisOperation;
  if (
    !Object.hasOwn(redisOperations, op) ||
    !object(input) ||
    Object.keys(input).some((k) => !Object.hasOwn(redisExamples[op], k))
  )
    invalid("Choose a Redis operation and provide only its listed fields.");
  const key = op === "scan" ? "" : text(input.key, 256);
  if (op !== "scan" && !/^[A-Za-z0-9_:./-]+$/.test(key))
    invalid("Use a nonempty logical key without spaces or patterns.");
  const limit = () =>
    integer(input.limit === undefined ? 50 : input.limit, 100, 1);
  const value = () => text(input.value);
  const field = () => {
    const name = text(input.field, 128);
    if (!name) invalid("Enter a hash field.");
    return name;
  };
  const ttl = () => integer(input.ttl, 31536000, 1);
  switch (op) {
    case "scan": {
      const cursor = text(input.cursor === undefined ? "0" : input.cursor, 20);
      if (
        !/^(0|[1-9][0-9]*)$/.test(cursor) ||
        BigInt(cursor) > 18446744073709551615n
      )
        invalid("Invalid scan cursor.");
      return { op, key, cursor, limit: limit() };
    }
    case "set":
      return {
        op,
        key,
        value: value(),
        ttl: input.ttl === undefined ? undefined : ttl(),
      };
    case "expire":
      return { op, key, ttl: ttl() };
    case "increment":
    case "decrement":
      return {
        op,
        key,
        amount: integer(
          input.amount === undefined ? 1 : input.amount,
          1000000000,
          1,
        ),
      };
    case "push":
    case "add":
    case "remove":
    case "sortedRemove":
    case "publish":
      return { op, key, value: value() };
    case "range":
    case "sortedRange":
      return {
        op,
        key,
        offset: integer(input.offset === undefined ? 0 : input.offset, 1000000),
        limit: limit(),
      };
    case "hashGet":
    case "hashDelete":
      return { op, key, field: field() };
    case "hashSet":
      return { op, key, field: field(), value: value() };
    case "sortedAdd": {
      const score = input.score;
      if (typeof score !== "number" || !Number.isFinite(score))
        invalid("Expected a numeric score.");
      return { op, key, score, value: value() };
    }
    case "streamAdd": {
      if (!object(input.fields)) invalid("Provide stream fields.");
      const fields = Object.entries(input.fields);
      if (!fields.length || fields.length > 32) invalid("Use 1–32 fields.");
      return {
        op,
        key,
        fields: fields.flatMap(([k, v]) => {
          if (!/^[a-zA-Z_][a-zA-Z0-9_-]{0,63}$/.test(k))
            invalid("Invalid stream field.");
          return [k, text(v, 1024)];
        }),
      };
    }
    case "streamRead": {
      const after = text(input.after === undefined ? "0-0" : input.after, 41);
      if (!/^[0-9]{1,20}-[0-9]{1,20}$/.test(after))
        invalid("Use a stream ID like 0-0.");
      return { op, key, after, limit: limit() };
    }
    default:
      return { op, key };
  }
}
export type RedisPlan = ReturnType<typeof redisPlan>;
