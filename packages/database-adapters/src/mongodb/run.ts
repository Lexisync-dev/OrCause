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
    !["find", "findOne"].includes(plan.operation),
    async (db, abort) => {
      const target = db.collection(collection);
      const options = { signal: abort, maxTimeMS: 5000 };
      const { operation, insert, set } = plan;
      if (operation === "insertOne" || operation === "insertMany") {
        const result = await target.insertMany(insert, {
          ...options,
          ordered: true,
        });
        return { insertedCount: result.insertedCount };
      }
      if (
        operation === "deleteOne" ||
        operation === "deleteMany" ||
        operation === "updateOne" ||
        operation === "updateMany" ||
        operation === "upsert"
      ) {
        if (!Object.keys(filter).length) throw Error();
        const many = operation.endsWith("Many");
        let where: import("mongodb").Document = filter;
        if (many) {
          // Recheck the predicate and lock the affected set to the observed IDs.
          const ids = [];
          for await (const row of target.find(filter, {
            ...options,
            projection: { _id: 1 },
            limit: limit + 1,
            batchSize: 10,
          })) {
            if (ids.length >= limit) throw Error();
            ids.push(row._id);
          }
          where = { $and: [filter, { _id: { $in: ids } }] };
        }
        if (operation.startsWith("delete")) {
          const result = many
            ? await target.deleteMany(where, options)
            : await target.deleteOne(where, options);
          return { deletedCount: result.deletedCount };
        }
        const result = many
          ? await target.updateMany(where, { $set: set }, options)
          : await target.updateOne(
              where,
              { $set: set },
              { ...options, upsert: operation === "upsert" },
            );
        return {
          matchedCount: result.matchedCount,
          modifiedCount: result.modifiedCount,
          upsertedCount: result.upsertedCount,
        };
      }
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
