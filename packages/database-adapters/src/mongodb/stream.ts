import {
  type ChangeStreamDocument,
  type Document,
  MongoServerError,
} from "mongodb";
import { MongoHistoryLost, withMongodb } from "./connection";

export interface WatchSource {
  collection: string;
  event: string;
  filter: Record<string, unknown>;
}
export async function readStream<T>(
  secret: string,
  source: WatchSource,
  after: Document | null,
  signal: AbortSignal,
  consume: (change: ChangeStreamDocument) => T,
) {
  const { collection, event } = source;
  if (
    !/^[A-Za-z_][A-Za-z0-9_-]{0,62}$/.test(collection) ||
    !["insert", "update", "replace", "delete"].includes(event)
  )
    throw Error("Invalid watch source.");
  for (const [key, v] of Object.entries(source.filter)) {
    if (
      !/^(fullDocument|documentKey)\.[a-zA-Z_][a-zA-Z0-9_-]*(\.[a-zA-Z_][a-zA-Z0-9_-]*)*$/.test(
        key,
      ) ||
      !["string", "boolean", "number"].includes(typeof v)
    )
      throw Error("Invalid change filter.");
  }
  return withMongodb(
    secret,
    false,
    async (db, abort) => {
      // Activation and resumption must use the same pipeline and options.
      const pipeline = [
        {
          $match: {
            $or: [
              { operationType: event, ...source.filter },
              { operationType: "invalidate" },
            ],
          },
        },
      ];
      const cursor = db.collection(collection).watch(pipeline, {
        ...(after ? { resumeAfter: after } : {}),
        fullDocument: "updateLookup",
        maxAwaitTimeMS: 250,
        batchSize: 10,
        timeoutMS: 4000,
      });
      const close = () => void cursor.close().catch(() => {});
      abort.addEventListener("abort", close, { once: true });
      try {
        const rows: T[] = [];
        let previous: unknown;
        const deadline = Date.now() + 3000;
        do {
          abort.throwIfAborted();
          const next = await cursor.tryNext();
          abort.throwIfAborted();
          if (!next) break;
          if (next.operationType === "invalidate") {
            // Deliver earlier changes first. The next session must still observe invalidation.
            if (rows.length && previous)
              return { rows, token: previous, more: true };
            throw new MongoHistoryLost();
          }
          if (next.operationType !== event) throw Error();
          // A change racing activation is itself the starting watermark.
          if (!after) return { rows, token: next._id, more: false };
          previous = next._id;
          rows.push(consume(next));
        } while (rows.length < 50 && Date.now() < deadline);
        if (!cursor.resumeToken) throw Error();
        return {
          rows,
          token: cursor.resumeToken,
          more: rows.length === 50 || Date.now() >= deadline,
        };
      } catch (error) {
        if (
          error instanceof MongoServerError &&
          [260, 280, 286].includes(Number(error.code))
        )
          throw new MongoHistoryLost();
        throw error;
      } finally {
        abort.removeEventListener("abort", close);
        await cursor.close();
      }
    },
    signal,
  );
}
