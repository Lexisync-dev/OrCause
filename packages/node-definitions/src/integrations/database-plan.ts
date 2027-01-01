import { invalid, object } from "../core/validation";
export interface DatabasePlan {
  mode: "read" | "write" | "query";
  text: string;
  values: unknown[];
  limit: number;
}
export type PostgresPlan = DatabasePlan;
type Settings = Record<string, string>;
function identifier(key: string, mysql = false) {
  if (
    !/^[A-Za-z_][A-Za-z0-9_]{0,62}$/.test(key) ||
    Object.hasOwn(Object.prototype, key) ||
    key === "prototype"
  )
    invalid("Use simple database identifiers up to 63 characters.");
  return mysql ? `\`${key}\`` : `"${key}"`;
}
function columns(list: string, mysql = false) {
  const names = list.split(",").map((x) => identifier(x.trim(), mysql));
  if (names.length > 64 || new Set(names).size !== names.length)
    invalid("Choose up to 64 distinct columns.");
  return names;
}
function fields(value: unknown, mysql = false) {
  if (!object(value) || Object.keys(value).length > 64)
    invalid("Use an object with up to 64 columns.");
  return Object.entries(value).map(
    ([key, item]) => [identifier(key, mysql), item] as const,
  );
}
function scalar(value: unknown) {
  if (
    value !== null &&
    typeof value !== "boolean" &&
    !Number.isFinite(value) &&
    (typeof value !== "string" || value.includes("\0"))
  )
    invalid("Use text, numbers, booleans or null for database values.");
  return value;
}
export function validateRelation(config: Settings, mysql = false) {
  if (config.operation === "upsert") columns(config.conflict, mysql);
  if (
    !Number.isInteger(Number(config.limit)) ||
    Number(config.limit) < 1 ||
    Number(config.limit) > 500
  )
    invalid("Set a limit between 1 and 500.");
  return `${identifier(config.schema, mysql)}.${identifier(config.table, mysql)}`;
}
export function postgresPlan(config: Settings, input: unknown): PostgresPlan {
  return compile(config, input, false);
}
export function mysqlPlan(config: Settings, input: unknown) {
  return {
    ...compile(config, input, true),
    schema: config.schema,
    table: config.table,
    operation: config.operation,
  };
}
// Keep SQL structure static. Bind all text literals through placeholders.
export function mysqlParameterCount(text: string) {
  if (
    !/^select\s/i.test(text) ||
    text.length > 8192 ||
    /[;\0@#'"\\]|--|\/\*|\{\{|\b(?:into|load_file|sleep|benchmark|get_lock|release_lock|for|lock)\b/i.test(
      text,
    )
  )
    invalid(
      "Use a single read-only SELECT. Bind literal values with ? and omit comments.",
    );
  const simple = text.replace(/`[A-Za-z_][A-Za-z0-9_]*`/g, "");
  if (simple.includes("`")) invalid("Use simple quoted identifiers.");
  let depth = 0;
  for (const ch of simple) {
    if (ch === "(") depth++;
    if (ch === ")" && --depth < 0) invalid("Unbalanced SQL parentheses.");
  }
  if (depth) invalid("Unbalanced SQL parentheses.");
  return simple.split("?").length - 1;
}
function compile(
  config: Settings,
  input: unknown,
  mysql: boolean,
): DatabasePlan {
  const { operation } = config;
  const values: unknown[] = [];
  if (new TextEncoder().encode(JSON.stringify(input)).length > 60000)
    invalid("Database parameters exceed 60 KB.");
  function bind(value: unknown) {
    values.push(scalar(value));
    return mysql ? "?" : `$${values.length}`;
  }
  function where(filters: unknown, required = false) {
    const pairs = fields(filters, mysql);
    if (!pairs.length && required) invalid("Specify at least one filter.");
    return pairs.length
      ? " WHERE " +
          pairs
            .map(([name, value]) =>
              value === null ? `${name} IS NULL` : `${name} = ${bind(value)}`,
            )
            .join(" AND ")
      : "";
  }

  const limit = Number(config.limit);
  if (!Number.isInteger(limit) || limit < 1 || limit > 500)
    invalid("Set a limit between 1 and 500.");
  if (operation === "query") {
    const text = config.sql.trim().replace(/;$/, "");
    if (
      !mysql &&
      (!/^select\s/i.test(text) ||
        text.length > 8192 ||
        /[;\0]|\{\{/.test(text))
    )
      invalid("Use one SELECT with $1, $2 parameters, up to 8192 characters.");
    if (!Array.isArray(input) || input.length > 64)
      invalid("Provide up to 64 positional parameters as a JSON array.");
    if (mysql && mysqlParameterCount(text) !== input.length)
      invalid("Provide one parameter per ? placeholder.");
    return { mode: "query", text, values: input.map(scalar), limit };
  }
  const table = validateRelation(config, mysql);
  if (operation === "select") {
    const projection = config.columns.trim()
      ? columns(config.columns, mysql).join(", ")
      : "*";
    const direction = config.direction;
    if (direction !== "asc" && direction !== "desc")
      invalid("Invalid sort direction.");
    const sort = config.orderBy
      ? ` ORDER BY ${identifier(config.orderBy, mysql)} ${direction.toUpperCase()}`
      : "";
    const offset = Number(config.offset ?? 0);
    if (
      mysql &&
      (!Number.isSafeInteger(offset) || offset < 0 || offset > 1000000)
    )
      invalid("Use an offset from 0 to 1000000.");
    return {
      mode: "read",
      text: `SELECT ${projection} FROM ${table}${where(input)}${sort} LIMIT ${mysql ? `${limit} OFFSET ${offset}` : bind(limit)}`,
      values,
      limit,
    };
  }
  if (operation === "delete")
    return {
      mode: "write",
      text: `DELETE FROM ${table}${where(input, true)}${mysql ? ` LIMIT ${limit + 1}` : ""}`,
      values,
      limit,
    };
  if (operation === "update") {
    if (
      !object(input) ||
      Object.keys(input).length !== 2 ||
      !Object.hasOwn(input, "set") ||
      !Object.hasOwn(input, "where")
    )
      invalid("Use set and where objects.");
    const updates = fields(input.set, mysql);
    if (!updates.length) invalid("Provide at least one value to update.");
    const set = updates
      .map(([key, value]) => `${key} = ${bind(value)}`)
      .join(", ");
    return {
      mode: "write",
      text: `UPDATE ${table} SET ${set}${where(input.where, true)}${mysql ? ` LIMIT ${limit + 1}` : ""}`,
      values,
      limit,
    };
  }
  if (operation === "insert" || operation === "upsert") {
    const row = fields(input, mysql);
    if (!row.length) invalid("Provide at least one column.");
    const keys = row.map(([key]) => key);
    let text = `INSERT INTO ${table} (${keys.join(", ")}) VALUES (${row.map(([, v]) => bind(v)).join(", ")})`;
    if (operation === "upsert") {
      const conflict = columns(config.conflict, mysql);
      if (conflict.some((key) => !keys.includes(key)))
        invalid("Include every conflict column in the row.");
      const updates = keys
        .filter((k) => !conflict.includes(k))
        .map((k) => `${k} = ${mysql ? "incoming" : "EXCLUDED"}.${k}`);
      if (!updates.length) invalid("Provide a non-key column to update.");
      text += mysql
        ? ` AS incoming ON DUPLICATE KEY UPDATE ${updates.join(", ")}`
        : ` ON CONFLICT (${conflict.join(", ")}) DO UPDATE SET ${updates.join(", ")}`;
    }
    return { mode: "write", text, values, limit };
  }
  invalid("Unsupported database operation.");
}
