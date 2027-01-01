import { pollOrigin, pollPage } from "../core/poll";
import type { PollSource } from "../core/query";
import { withPostgres } from "./postgres";
import { postgresSource } from "./postgres-source";
import { postgresTarget } from "./postgres-target";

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
  const origin = pollOrigin(postgresTarget(secret), source, "postgres");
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
      return pollPage(source, origin, query.baseline, fields, rows);
    },
    signal,
  );
}
