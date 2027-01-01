import { createHash } from "node:crypto";
import { type Db, MongoClient } from "mongodb";
import { mongodbTarget } from "./target";

export class MongoHistoryLost extends Error {}
const pools = new Map<string, { client: MongoClient; active: number }>();
function poolFor(target: ReturnType<typeof mongodbTarget>) {
  const key = createHash("sha256").update(JSON.stringify(target)).digest("hex");
  const current = pools.get(key);
  if (current) return current;
  if (pools.size >= 32) {
    const idle = [...pools].find(([, p]) => !p.active);
    if (!idle) throw Error("No free connections.");
    pools.delete(idle[0]);
    void idle[1].client.close().catch(() => {});
  }
  const { host, port, user, password, database, tls } = target;
  const client = new MongoClient(`mongodb://${host}:${port}`, {
    auth: { username: user, password },
    authSource: database,
    directConnection: true,
    tls: tls === "verify-full",
    retryReads: false,
    retryWrites: false,
    maxPoolSize: 3,
    maxIdleTimeMS: 15000,
    serverSelectionTimeoutMS: 4000,
    connectTimeoutMS: 4000,
    socketTimeoutMS: 8000,
    waitQueueTimeoutMS: 2000,
    promoteLongs: false,
    monitorCommands: false,
  });
  const entry = { client, active: 0 };
  pools.set(key, entry);
  return entry;
}
export async function withMongodb<T>(
  secret: string,
  write: boolean,
  work: (db: Db, signal: AbortSignal) => Promise<T>,
  signal?: AbortSignal,
) {
  try {
    const target = mongodbTarget(secret);
    if (write && !target.allowWrites) throw Error();
    const timeout = AbortSignal.timeout(10000);
    const abort = signal ? AbortSignal.any([signal, timeout]) : timeout;
    abort.throwIfAborted();
    const pool = poolFor(target);
    pool.active++;
    try {
      await pool.client.connect();
      abort.throwIfAborted();
      return await work(pool.client.db(target.database), abort);
    } finally {
      pool.active--;
    }
  } catch (error) {
    if (error instanceof MongoHistoryLost) throw error;
    throw Error("MongoDB operation failed.");
  }
}
