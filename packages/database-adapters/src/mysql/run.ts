import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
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
      if (
        mode !== "query" &&
        (plan.schema !== database ||
          !/^[A-Za-z_][A-Za-z0-9_]{0,62}$/.test(plan.table))
      )
        throw Error("Invalid database target.");
      if (mode === "write") {
        // Hold a metadata lock through commit so a concurrent DDL cannot swap in a nontransactional table.
        await client.query(`SELECT 1 FROM \`${plan.table}\` LIMIT 0`);
        const [tables] = await client.execute<RowDataPacket[]>(
          "SELECT ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND CAST(TABLE_NAME AS BINARY)=CAST(? AS BINARY)",
          [plan.table],
        );
        if (tables.length !== 1 || tables[0].ENGINE !== "InnoDB")
          throw Error("Requires InnoDB.");
        const [result] = await client.execute<ResultSetHeader>({
          sql: text,
          values,
        });
        const rowCount =
          plan.operation === "upsert" && result.affectedRows === 2
            ? 1
            : result.affectedRows;
        if (rowCount > limit || result.warningStatus)
          throw Error("Write rejected.");
        return { rowCount, rows: [] };
      }
      const [rows, fields] = await client.execute<RowDataPacket[][]>({
        sql:
          mode === "query"
            ? `SELECT * FROM (${text}) AS workflow_rows LIMIT ${limit}`
            : text,
        rowsAsArray: true,
        values,
      });
      if (rows.length > limit) throw Error("Too many rows.");
      return normalizeRows(fields, rows);
    },
    signal,
  );
}
