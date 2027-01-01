import type { RowDataPacket } from "mysql2/promise";
import { type DatabasePlan, normalizeRows } from "../core/query";
import { withMysql } from "./connection";

// Only the leased worker supplies compiled plans. Never accept SQL plans over the API.
export function runMysql(
  secret: string,
  plan: DatabasePlan & { schema: string; table: string; operation: string },
  signal?: AbortSignal,
) {
  const { mode, text, values, limit } = plan;
  if (!Number.isInteger(limit) || limit < 1 || limit > 500)
    throw Error("Invalid row limit.");
  return withMysql(
    secret,
    mode,
    async (client, database) => {
      if (mode !== "read" || plan.schema !== database)
        throw Error("Invalid read target.");
      const [rows, fields] = await client.execute<RowDataPacket[][]>({
        sql: text,
        rowsAsArray: true,
        values,
      });
      if (rows.length > limit) throw Error("Too many rows.");
      return normalizeRows(fields, rows);
    },
    signal,
  );
}
