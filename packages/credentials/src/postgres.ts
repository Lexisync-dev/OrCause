import { createHash } from "node:crypto";
import { Pool, type PoolClient } from "pg";
import { postgresSource } from "./postgres-source";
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
  { schema, table, polling }: import("@workflow/contracts").PostgresDiscovery,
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
      ...(polling && schema && table
        ? { source: await postgresSource(client, schema, table) }
        : {}),
      names: result.rows.slice(0, 200).map((row) => row.name),
      truncated: result.rows.length > 200,
    };
  });
}

// Only called with a trusted compiler result from the leased host adapter.
export function runPostgres(
  secret: string,
  plan: {
    mode: "read" | "query" | "write";
    text: string;
    values: unknown[];
    limit: number;
  },
  signal?: AbortSignal,
) {
  return withPostgres(
    secret,
    plan.mode,
    async (client) => {
      const { limit, mode, text, values } = plan;
      if (!Number.isInteger(limit) || limit < 1 || limit > 500)
        throw Error("Invalid row bound.");
      if (mode === "write") {
        const { rowCount } = await client.query(text, values);
        if (rowCount === null || rowCount > limit)
          throw Error("Write limit exceeded.");
        return { rowCount, rows: [] };
      }
      // The portal bounds result rows even if the supplied SELECT has its own LIMIT.
      if (mode === "query") {
        if (!/^select\s/i.test(text) || text.includes(";"))
          throw Error("Invalid query.");
        await client.query(
          `DECLARE workflow_rows NO SCROLL CURSOR FOR ${text}`,
          values,
        );
      }
      const { fields, rows } = await client.query({
        text:
          mode === "query" ? `FETCH FORWARD ${limit} FROM workflow_rows` : text,
        values: mode === "query" ? [] : values,
        rowMode: "array",
      });
      const names = fields.map((f) => f.name);
      if (
        names.length > 64 ||
        new Set(names).size !== names.length ||
        names.some(
          (n) => Object.hasOwn(Object.prototype, n) || n === "prototype",
        )
      )
        throw Error("Invalid result columns.");
      const data = rows.map((row) =>
        Object.fromEntries(names.map((key, i) => [key, row[i]])),
      );
      const json = JSON.stringify(data);
      if (Buffer.byteLength(json) > 60000 || json.includes("\\u0000"))
        throw Error("Invalid PostgreSQL result.");
      return { rowCount: rows.length, rows: JSON.parse(json) };
    },
    signal,
  );
}
