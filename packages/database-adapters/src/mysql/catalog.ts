import type { MysqlCatalog, MysqlDiscovery } from "@workflow/contracts";
import type { RowDataPacket } from "mysql2/promise";
import { withMysql } from "./connection";
import { mysqlSource } from "./source";
export function discoverMysql(
  secret: string,
  { schema, table, polling }: MysqlDiscovery,
): Promise<MysqlCatalog> {
  return withMysql(secret, "read", async (client, database) => {
    if (schema && schema !== database) throw Error("Unknown database.");
    const field = table
      ? "COLUMN_NAME"
      : schema
        ? "TABLE_NAME"
        : "TABLE_SCHEMA";
    const [rows] = await client.execute<RowDataPacket[]>(
      `SELECT DISTINCT ${field} AS name FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA=DATABASE() AND (? IS NULL OR TABLE_NAME=?) AND ${field} REGEXP '^[A-Za-z_][A-Za-z0-9_]{0,62}$'
ORDER BY name LIMIT 201`,
      [table ?? null, table ?? null],
    );
    return {
      ...(polling && table ? { source: await mysqlSource(client, table) } : {}),
      names: rows.slice(0, 200).map((row) => String(row.name)),
      truncated: rows.length > 200,
    };
  });
}
