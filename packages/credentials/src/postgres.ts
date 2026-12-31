import { createHash } from "node:crypto";
import { Pool, type PoolClient } from "pg";
import { postgresTarget } from "./postgres-target";

type Target = ReturnType<typeof postgresTarget>;
const pools = new Map<string, Pool>();
function poolFor(target: Target) {
  // Include the password so rotation never borrows a session from the previous grant.
  const key = createHash("sha256").update(JSON.stringify(target)).digest("hex");
  const existing = pools.get(key);
  if (existing) return existing;
  if (pools.size >= 32) {
    const idle = [...pools].find(
      ([, p]) => !p.waitingCount && p.totalCount === p.idleCount,
    );
    if (!idle) throw Error("Database connection limit reached.");
    pools.delete(idle[0]);
    void idle[1].end();
  }
  const { host, database, user, password, port, tls } = target;
  const pool = new Pool({
    host,
    database,
    user,
    password,
    port,
    ssl:
      tls === "disable"
        ? false
        : { rejectUnauthorized: true, servername: host },
    application_name: "orcause-postgres",
    connectionTimeoutMillis: 4000,
    idleTimeoutMillis: 15000,
    max: 3,
    maxLifetimeSeconds: 300,
    allowExitOnIdle: true,
    statement_timeout: 5000,
    query_timeout: 7000,
    idle_in_transaction_session_timeout: 7000,
    lock_timeout: 2000,
  });
  // An idle socket error is handled by pg-pool. Driver messages may contain private data.
  pool.on("error", () => {});
  pools.set(key, pool);
  return pool;
}

export async function withPostgres<T>(
  secret: string,
  mode: "read" | "write" | "query",
  op: (client: PoolClient) => Promise<T>,
  signal?: AbortSignal,
) {
  const target = postgresTarget(secret);
  if (
    (mode === "write" && !target.allowWrites) ||
    (mode === "query" && !target.allowQuery)
  )
    throw Error("Operation disabled.");
  signal?.throwIfAborted();
  const client = await poolFor(target).connect();
  let discard = true;
  try {
    await client.query(mode === "write" ? "BEGIN" : "BEGIN READ ONLY");
    signal?.throwIfAborted();
    const result = await op(client);
    signal?.throwIfAborted();
    await client.query("COMMIT");
    // Custom SELECTs can change session settings. Never return these clients to the pool.
    discard = mode === "query";
    return result;
  } finally {
    // Closing an incomplete session rolls back its transaction, including validation failures.
    client.release(discard);
  }
}

export function discoverPostgres(
  secret: string,
  { schema, table }: import("@workflow/contracts").PostgresDiscovery,
) {
  return withPostgres(secret, "read", async (client) => {
    const column = table
      ? "column_name"
      : schema
        ? "table_name"
        : "table_schema";
    const result = await client.query<{ name: string }>(
      `SELECT DISTINCT ${column} AS name FROM information_schema.columns
 WHERE table_schema NOT IN ('pg_catalog','information_schema') AND table_schema !~ '^pg_'
 AND ($1::text IS NULL OR table_schema=$1)
 AND ($2::text IS NULL OR table_name=$2)
 AND ${column} ~ '^[A-Za-z_][A-Za-z0-9_]{0,62}$'
 ORDER BY name LIMIT 201`,
      [schema ?? null, table ?? null],
    );
    return {
      names: result.rows.slice(0, 200).map((row) => row.name),
      truncated: result.rows.length > 200,
    };
  });
}
