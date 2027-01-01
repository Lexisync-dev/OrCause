import type { MongodbPlan } from "@workflow/contracts";
import { BSON, type Document, ObjectId } from "mongodb";
import { collectDocuments } from "../core/document";
import { withMongodb } from "./connection";

// Input is already validated. Only decode the two supported Extended JSON tags.
function decode(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(decode);
  if (!value || typeof value !== "object") return value;
  if (value instanceof Object && Object.keys(value).length === 1) {
    if ("$oid" in value && typeof value.$oid === "string")
      return new ObjectId(value.$oid);
    if ("$date" in value && typeof value.$date === "string")
      return new Date(value.$date);
  }
  return decodeDoc(value as Document);
}
function decodeDoc(value: Document): Document {
  return Object.fromEntries(
    Object.entries(value).map(([k, v]) => {
      return [k, decode(v)];
    }),
  );
}
function encode(value: unknown): unknown {
  if (value instanceof ObjectId) return { $oid: value.toHexString() };
  if (value instanceof Date) return { $date: value.toISOString() };
  if (value instanceof BSON.Long) return { $numberLong: value.toString() };
  if (value instanceof BSON.Decimal128)
    return { $numberDecimal: value.toString() };
  if (Array.isArray(value)) return value.map(encode);
  if (value && typeof value === "object") {
    if (Object.getPrototypeOf(value) !== Object.prototype) throw Error();
    return Object.fromEntries(
      Object.entries(value).map(([key, v]) => [key, encode(v)]),
    );
  }
  return value;
}
// Only called with plans compiled by the leased worker.
export function runMongodb(
  secret: string,
  plan: MongodbPlan,
  signal?: AbortSignal,
) {
  const { collection, limit, skip, projection, sort } = plan;
  return withMongodb(
    secret,
    !["count", "aggregate", "find", "findOne"].includes(plan.operation),
    async (
      db,
      abort,
    ): Promise<
      Awaited<ReturnType<typeof collectDocuments>> | Record<string, number>
    > => {
      const target = db.collection(collection);
      const options = { signal: abort, maxTimeMS: 5000 };
      const { operation } = plan;
      const filter = decodeDoc(plan.filter),
        set = decodeDoc(plan.set),
        insert = plan.insert.map(decodeDoc);
      if (operation === "count")
        return { count: await target.countDocuments(filter, options) };
      if (operation === "aggregate")
        return collectDocuments(
          target.aggregate(
            [...plan.pipeline.map(decodeDoc), { $limit: limit }],
            { ...options, allowDiskUse: false, batchSize: 10 },
          ),
          limit,
          encode,
        );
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
        let where: Document = filter;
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
      return collectDocuments(cursor, limit, encode);
    },
    signal,
  );
}
