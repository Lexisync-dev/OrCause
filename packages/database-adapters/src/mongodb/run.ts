import type { MongodbPlan } from "@workflow/contracts";
import { collectDocuments } from "../core/document";
import { withMongodb } from "./connection";

// Only called with plans compiled by the leased worker.
export function runMongodb(
  secret: string,
  plan: MongodbPlan,
  signal?: AbortSignal,
) {
  const { collection, filter, limit, skip, projection, sort } = plan;
  return withMongodb(
    secret,
    false,
    async (db, abort) => {
      const target = db.collection(collection);
      const options = { signal: abort, maxTimeMS: 5000 };
      const cursor = target.find(filter, {
        ...options,
        limit,
        skip,
        projection,
        sort,
        batchSize: 10,
      });
      return collectDocuments(cursor, limit, (x) => x);
    },
    signal,
  );
}
