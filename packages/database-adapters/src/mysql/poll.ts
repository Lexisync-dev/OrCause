import type { RowDataPacket } from "mysql2/promise";
import { pollOrigin, pollPage } from "../core/poll";
import type { PollSource } from "../core/query";
import { withMysql } from "./connection";
import { mysqlIdentifier, mysqlSource } from "./source";
import { mysqlTarget } from "./target";

export function mysqlRowQuery(source: PollSource, position: string[] | null) {
  const change = source.event === "change";
  if (!change && source.event !== "insert") throw Error("Invalid row event.");
  const baseline = position === null && source.start === "latest";
  const table = mysqlIdentifier(source.table);
  const id = `r.${mysqlIdentifier(source.key)}`;
  const direction = baseline ? "DESC" : "ASC";
  if (
    position?.length &&
    (position.length !== (change ? 2 : 1) ||
      !/^-?\d{1,20}$/.test(position[0]) ||
      BigInt(position[0]) < -9223372036854775808n ||
      BigInt(position[0]) > 18446744073709551615n)
  )
    throw Error("Invalid row key.");
  // Cast explicitly to avoid implicit float comparison of large integer keys.
  const stamp = change ? `r.${mysqlIdentifier(source.timestamp)}` : "";
  const instant = change
    ? `DATE_FORMAT(${stamp},'%Y-%m-%dT%H:%i:%s.%fZ')`
    : "NULL";
  const order = change
    ? `${stamp} ${direction}, ${id} ${direction}`
    : `${id} ${direction}`;
  const afterKey = `${id}>CAST(? AS DECIMAL(20,0))`;
  let where = position?.length ? `WHERE ${afterKey}` : "";
  let values = position ?? [];
  if (change && position?.length) {
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/.test(position[1]))
      throw Error("Invalid timestamp cursor.");
    const time = position[1].slice(0, -1).replace("T", " ");
    where = `WHERE ${stamp}>CAST(? AS DATETIME(6)) OR (${stamp}=CAST(? AS DATETIME(6)) AND ${afterKey})`;
    values = [time, time, position[0]];
  }
  return {
    baseline,
    values,
    text: `SELECT CAST(${id} AS CHAR), ${instant}, ${baseline ? "NULL" : "r.*"} FROM ${table} r ${where} ORDER BY ${order} LIMIT ${baseline ? 1 : 51}`,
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
      if (
        source.event === "change" &&
        !info.timestamps.includes(source.timestamp)
      )
        throw Error("Unsupported timestamp.");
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
