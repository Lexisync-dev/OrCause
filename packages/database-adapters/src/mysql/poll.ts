import type { RowDataPacket } from "mysql2/promise";
import { pollOrigin, pollPage } from "../core/poll";
import type { PollSource } from "../core/query";
import { withMysql } from "./connection";
import { mysqlIdentifier, mysqlSource } from "./source";
import { mysqlTarget } from "./target";

export function mysqlRowQuery(source: PollSource, position: string[] | null) {
  if (source.event !== "insert") throw Error("Invalid row event.");
  const baseline = position === null && source.start === "latest";
  const table = mysqlIdentifier(source.table);
  const id = `r.${mysqlIdentifier(source.key)}`;
  const direction = baseline ? "DESC" : "ASC";
  if (
    position?.length &&
    (position.length !== 1 ||
      !/^-?\d{1,20}$/.test(position[0]) ||
      BigInt(position[0]) < -9223372036854775808n ||
      BigInt(position[0]) > 18446744073709551615n)
  )
    throw Error("Invalid row key.");
  // Cast explicitly to avoid implicit float comparison of large integer keys.
  const where = position?.length ? `WHERE ${id}>CAST(? AS DECIMAL(20,0))` : "";
  return {
    baseline,
    values: position ?? [],
    text: `SELECT CAST(${id} AS CHAR), NULL, ${baseline ? "NULL" : "r.*"} FROM ${table} r ${where} ORDER BY ${id} ${direction} LIMIT ${baseline ? 1 : 51}`,
  };
}
export function readMysqlRows(
  secret: string,
  source: PollSource,
  position: string[] | null,
  signal: AbortSignal,
) {
  const target = mysqlTarget(secret);
  if (source.schema !== target.database)
    throw Error("Invalid polling database.");
  const query = mysqlRowQuery(source, position);
  const origin = pollOrigin(target, source, "mysql");
  return withMysql(
    secret,
    "read",
    async (client) => {
      const info = await mysqlSource(client, source.table);
      if (!info.key || info.key !== source.key)
        throw Error("Unsupported primary key.");
      signal.throwIfAborted();
      const [rows, fields] = await client.execute<RowDataPacket[][]>({
        sql: query.text,
        rowsAsArray: true,
        values: query.values,
      });
      return pollPage(source, origin, query.baseline, fields, rows);
    },
    signal,
  );
}
