import { createHash } from "node:crypto";
import { withPostgres } from "./postgres";
import { postgresSource } from "./postgres-source";
import { postgresTarget } from "./postgres-target";

export interface PollSource {
  schema: string;
  table: string;
  key: string;
  event: string;
  start: string;
  timestamp: string;
}
function column(name: string) {
  if (!/^[A-Za-z_][A-Za-z0-9_]{0,62}$/.test(name))
    throw Error("Invalid source identifier.");
  return `"${name}"`;
}
export function rowQuery(source: PollSource, position: string[] | null) {
  const { schema, table, key, event, start } = source;
  const change = event === "change";
  if (!change && event !== "insert") throw Error("Invalid row event.");
  const baseline = position === null && start === "latest";
  const id = `r.${column(key)}`;
  const relation = `${column(schema)}.${column(table)}`;
  const direction = baseline ? "DESC" : "ASC";
  if (
    position?.length &&
    (position.length !== (change ? 2 : 1) || !/^-?\d{1,19}$/.test(position[0]))
  )
    throw Error("Invalid key.");
  const stamp = change ? `r.${column(source.timestamp)}` : "";
  const order = change
    ? `${stamp} ${direction}, ${id} ${direction}`
    : `${id} ${direction}`;
  const predicate = change
    ? `(${stamp},${id})>($2::timestamptz,$1)`
    : `${id}>$1`;
  const where = position?.length ? `WHERE ${predicate}` : "";
  // Avoid JS Date truncation when several changes land within a millisecond.
  const instant = change
    ? `to_char(${stamp} AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`
    : "NULL";
  // Fetch one extra key to detect a backlog. Never read a payload for the initial watermark.
  return {
    text: `SELECT ${id}::text AS id, ${instant}, ${baseline ? "NULL" : "r.*"} FROM ${relation} r ${where} ORDER BY ${order} LIMIT ${baseline ? 1 : 51}`,
    values: position ?? [],
    baseline,
  };
}
export async function readPostgresRows(
  secret: string,
  source: PollSource,
  position: string[] | null,
  signal: AbortSignal,
) {
  const query = rowQuery(source, position);
  const { host, port, user, database } = postgresTarget(secret);
  const origin = createHash("sha256")
    .update(
      JSON.stringify([
        host,
        port,
        user,
        database,
        source.schema,
        source.table,
        source.event,
        source.key,
        source.event === "change" ? source.timestamp : null,
      ]),
    )
    .digest("hex");
  return withPostgres(
    secret,
    "read",
    async (client) => {
      const info = await postgresSource(client, source.schema, source.table);
      if (
        source.event === "change" &&
        !info.timestamps.includes(source.timestamp)
      )
        throw Error("Expected a non-null timestamptz.");
      if (info.key !== source.key) throw Error("Unsupported primary key.");
      signal.throwIfAborted();
      const { rows, fields } = await client.query({
        text: query.text,
        values: query.values,
        rowMode: "array",
      });
      const names = fields.slice(2).map((f) => f.name);
      if (
        names.some(
          (name) =>
            Object.hasOwn(Object.prototype, name) || name === "prototype",
        )
      )
        throw Error("Invalid column.");
      const records = rows.slice(0, 50).map(([id, stamp, ...values]) => {
        const row = query.baseline
          ? {}
          : Object.fromEntries(names.map((k, i) => [k, values[i]]));
        if (source.event === "change") {
          if (typeof stamp !== "string" || stamp.length !== 27)
            throw Error("Invalid timestamp.");
          if (!query.baseline) row[source.timestamp] = stamp;
        }
        const json = JSON.stringify(row);
        if (Buffer.byteLength(json) > 60000 || json.includes("\\u0000"))
          throw Error("Row exceeds limits.");
        return {
          position: stamp ? [String(id), String(stamp)] : [String(id)],
          row: JSON.parse(json),
        };
      });
      return {
        origin,
        baseline: query.baseline,
        records,
        hasMore: rows.length > 50,
      };
    },
    signal,
  );
}
