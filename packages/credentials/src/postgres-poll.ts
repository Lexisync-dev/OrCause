import { withPostgres } from "./postgres";
import { postgresSource } from "./postgres-source";

export interface PollSource {
  schema: string;
  table: string;
  key: string;
  event: string;
  start: string;
}
function column(name: string) {
  if (!/^[A-Za-z_][A-Za-z0-9_]{0,62}$/.test(name))
    throw Error("Invalid source identifier.");
  return '"' + name + '"';
}
export function rowQuery(source: PollSource, position: string[] | null) {
  const { schema, table, key, event, start } = source;
  if (event !== "insert") throw Error("Invalid row event.");
  const baseline = position === null && start === "latest";
  const id = `r.${column(key)}`;
  const relation = `${column(schema)}.${column(table)}`;
  const direction = baseline ? "DESC" : "ASC";
  if (
    position?.length &&
    (position.length !== 1 || !/^-?\d{1,19}$/.test(position[0]))
  )
    throw Error("Invalid key.");
  const where = position?.length ? `WHERE ${id}>$1` : "";
  // Fetch one extra key to detect a backlog. Never read a payload for the initial watermark.
  return {
    text: `SELECT ${id}::text AS id, ${baseline ? "NULL" : "r.*"} FROM ${relation} r ${where} ORDER BY ${id} ${direction} LIMIT ${baseline ? 1 : 51}`,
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
  return withPostgres(
    secret,
    "read",
    async (client) => {
      const info = await postgresSource(client, source.schema, source.table);
      if (info.key !== source.key) throw Error("Unsupported primary key.");
      signal.throwIfAborted();
      const { rows, fields } = await client.query({
        text: query.text,
        values: query.values,
        rowMode: "array",
      });
      const names = fields.slice(1).map((f) => f.name);
      if (
        names.some(
          (name) =>
            Object.hasOwn(Object.prototype, name) || name === "prototype",
        )
      )
        throw Error("Invalid column.");
      const records = rows.slice(0, 50).map(([id, ...values]) => {
        const row = query.baseline
          ? {}
          : Object.fromEntries(names.map((k, i) => [k, values[i]]));
        const json = JSON.stringify(row);
        if (Buffer.byteLength(json) > 60000 || json.includes("\\u0000"))
          throw Error("Row exceeds limits.");
        return { position: [String(id)], row: JSON.parse(json) };
      });
      return { baseline: query.baseline, records, hasMore: rows.length > 50 };
    },
    signal,
  );
}
