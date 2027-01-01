import type { PoolConnection, RowDataPacket } from "mysql2/promise";

export function mysqlIdentifier(name: string) {
  if (
    !/^[A-Za-z_][A-Za-z0-9_]{0,62}$/.test(name) ||
    Object.hasOwn(Object.prototype, name) ||
    name === "prototype"
  )
    throw Error("Invalid MySQL identifier.");
  return `\`${name}\``;
}
export async function mysqlSource(client: PoolConnection, table: string) {
  const relation = mysqlIdentifier(table);
  // Only a declared, single-column primary key establishes the ordering contract.
  const [columns] = await client.execute<RowDataPacket[]>(
    `
SELECT c.COLUMN_NAME AS name,c.DATA_TYPE AS kind,c.IS_NULLABLE AS nullable,c.EXTRA AS extra,
  k.ORDINAL_POSITION AS pk
FROM information_schema.COLUMNS c
JOIN information_schema.TABLES t USING(TABLE_SCHEMA,TABLE_NAME)
LEFT JOIN information_schema.KEY_COLUMN_USAGE k
 ON k.TABLE_SCHEMA=c.TABLE_SCHEMA AND k.TABLE_NAME=c.TABLE_NAME AND k.COLUMN_NAME=c.COLUMN_NAME AND k.CONSTRAINT_NAME='PRIMARY'
WHERE c.TABLE_SCHEMA=DATABASE() AND CAST(c.TABLE_NAME AS BINARY)=CAST(? AS BINARY)
 AND t.TABLE_TYPE='BASE TABLE'
ORDER BY c.ORDINAL_POSITION LIMIT 65`,
    [table],
  );
  const unsupported = { key: null, timestamps: [] as string[] };
  if (!columns.length || columns.length > 64) return unsupported;
  const primary = columns.filter((c) => c.pk != null);
  if (
    primary.length !== 1 ||
    !["tinyint", "smallint", "mediumint", "int", "bigint"].includes(
      primary[0].kind,
    )
  )
    return unsupported;
  for (const c of columns) {
    if (c.extra.includes("INVISIBLE")) return unsupported;
    try {
      mysqlIdentifier(c.name);
    } catch {
      return unsupported;
    }
  }
  // Verify access to the entire event projection, including column-level grants.
  await client.query(`SELECT * FROM ${relation} LIMIT 0`);
  return {
    key: String(primary[0].name),
    timestamps: columns
      .filter(
        (c) =>
          c.nullable === "NO" && ["timestamp", "datetime"].includes(c.kind),
      )
      .map((c) => String(c.name)),
  };
}
