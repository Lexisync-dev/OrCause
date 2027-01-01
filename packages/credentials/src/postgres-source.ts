import type { PoolClient } from "pg";

// Only advertise keys that define a total order on a readable base table.
// Exclude inherited parents whose children need not share their primary key.
export async function postgresSource(
  client: PoolClient,
  schema: string,
  table: string,
) {
  const { rows } = await client.query<{
    name: string;
    primary: boolean;
    stamp: boolean;
  }>(
    `
 SELECT a.attname AS name,
   (a.atttypid IN ('int2'::regtype,'int4'::regtype,'int8'::regtype) AND EXISTS (
     SELECT 1 FROM pg_catalog.pg_index i WHERE i.indrelid=r.oid AND i.indisprimary
      AND i.indisvalid AND i.indnkeyatts=1 AND i.indkey[0]=a.attnum)) AS primary,
   (a.atttypid='timestamptz'::regtype AND a.attnotnull) AS stamp
 FROM pg_catalog.pg_class r JOIN pg_catalog.pg_namespace n ON n.oid=r.relnamespace
 JOIN pg_catalog.pg_attribute a ON a.attrelid=r.oid
 WHERE n.nspname=$1 AND r.relname=$2 AND n.nspname !~ '^pg_' AND n.nspname<>'information_schema'
 AND (r.relkind='p' OR (r.relkind='r' AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_inherits WHERE inhparent=r.oid)))
 AND a.attnum>0 AND NOT a.attisdropped
 AND has_schema_privilege(n.oid,'USAGE') AND has_table_privilege(r.oid,'SELECT')
 ORDER BY a.attnum`,
    [schema, table],
  );
  const supported = rows.filter(({ name }) =>
    /^[A-Za-z_][A-Za-z0-9_]{0,62}$/.test(name),
  );
  return {
    key: supported.find((r) => r.primary)?.name ?? null,
    timestamps: supported.filter((r) => r.stamp).map((r) => r.name),
  };
}
