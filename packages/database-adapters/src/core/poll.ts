import { createHash } from "node:crypto";
import type { PollSource } from "./query";

// Preserve existing PostgreSQL origin hashes across upgrades.
export function pollOrigin(
  {
    host,
    port,
    user,
    database,
  }: { host: string; port: number; user: string; database: string },
  source: PollSource,
  provider: "postgres" | "mysql",
) {
  return createHash("sha256")
    .update(
      JSON.stringify([
        ...(provider === "mysql" ? ["mysql"] : []),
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
}
export function pollPage(
  source: PollSource,
  origin: string,
  baseline: boolean,
  fields: { name: string }[],
  rows: unknown[][],
) {
  const names = fields.slice(2).map((f) => f.name);
  if (
    names.some(
      (name) => Object.hasOwn(Object.prototype, name) || name === "prototype",
    )
  )
    throw Error("Invalid column.");
  const records = rows.slice(0, 50).map(([id, stamp, ...values]) => {
    if (typeof id !== "string" || !/^-?\d{1,20}$/.test(id))
      throw Error("Invalid row key.");
    const row = baseline
      ? {}
      : Object.fromEntries(names.map((k, i) => [k, values[i]]));
    if (source.event === "change") {
      if (typeof stamp !== "string" || stamp.length !== 27)
        throw Error("Invalid timestamp.");
      if (!baseline) row[source.timestamp] = stamp;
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
    baseline,
    records,
    hasMore: rows.length > 50,
  };
}
