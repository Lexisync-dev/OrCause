import { createHash } from "node:crypto";
import { isIP } from "node:net";
import { createPool, type Pool, type PoolConnection } from "mysql2/promise";
import type { DatabasePlan } from "../core/query";
import { mysqlTarget } from "./target";

type Target = ReturnType<typeof mysqlTarget>;
const pools = new Map<string, { pool: Pool; active: number }>();
function poolFor(target: Target) {
  const key = createHash("sha256").update(JSON.stringify(target)).digest("hex");
  const current = pools.get(key);
  if (current) return current;
  if (pools.size >= 32) {
    const idle = [...pools].find(([, entry]) => !entry.active);
    if (!idle) throw Error("Connection limit reached.");
    pools.delete(idle[0]);
    void idle[1].pool.end().catch(() => {});
  }
  const { host, port, user, database, password, tls } = target;
  if (tls !== "disable" && isIP(host))
    throw Error("Use a DNS hostname for verified TLS.");
  const pool = createPool({
    host,
    port,
    user,
    database,
    password,
    ssl:
      tls === "disable"
        ? undefined
        : { rejectUnauthorized: true, verifyIdentity: true },
    flags: ["-LOCAL_FILES"],
    multipleStatements: false,
    charset: "utf8mb4",
    supportBigNumbers: true,
    bigNumberStrings: true,
    dateStrings: true,
    connectTimeout: 4000,
    connectionLimit: 3,
    maxIdle: 2,
    idleTimeout: 15000,
    waitForConnections: false,
    maxPreparedStatements: 50,
  });
  const entry = { pool, active: 0 };
  pools.set(key, entry);
  return entry;
}
export async function withMysql<T>(
  secret: string,
  mode: DatabasePlan["mode"],
  op: (client: PoolConnection, database: string) => Promise<T>,
  signal?: AbortSignal,
) {
  const target = mysqlTarget(secret);
  if (
    (mode === "write" && !target.allowWrites) ||
    (mode === "query" && !target.allowQuery)
  )
    throw Error("Operation disabled.");
  signal?.throwIfAborted();
  const entry = poolFor(target);
  entry.active++;
  try {
    const client = await entry.pool.getConnection();
    let discard = true;
    const abort = () => client.destroy();
    const timer = setTimeout(abort, 7000);
    signal?.addEventListener("abort", abort, { once: true });
    try {
      signal?.throwIfAborted();
      await client.query(
        "SET SESSION max_execution_time=5000, innodb_lock_wait_timeout=2, lock_wait_timeout=2, time_zone='+00:00'",
      );
      await client.query(
        mode === "write" ? "START TRANSACTION" : "START TRANSACTION READ ONLY",
      );
      signal?.throwIfAborted();
      const result = await op(client, target.database);
      signal?.throwIfAborted();
      await client.commit();
      discard = mode === "query";
      return result;
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
      if (discard) client.destroy();
      else client.release();
    }
  } catch {
    throw Error("MySQL operation failed.");
  } finally {
    entry.active--;
  }
}
