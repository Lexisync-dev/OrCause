import {
  type MongodbCatalog,
  type MongodbDiscovery,
  MongodbDiscoverySchema,
} from "@workflow/contracts";
import { withMongodb } from "./connection";

export function fieldPaths(
  value: unknown,
  fields: Set<string>,
  path = "",
  depth = 0,
) {
  if (
    !value ||
    typeof value !== "object" ||
    Object.getPrototypeOf(value) !== Object.prototype ||
    depth >= 6
  )
    return;
  for (const [key, child] of Object.entries(value)) {
    if (fields.size >= 200) return;
    if (
      !/^[a-zA-Z_][a-zA-Z0-9_-]{0,62}$/.test(key) ||
      Object.hasOwn(Object.prototype, key) ||
      key === "prototype"
    )
      continue;
    const name = path ? `${path}.${key}` : key;
    fields.add(name);
    fieldPaths(child, fields, name, depth + 1);
  }
}
export function discoverMongodb(
  secret: string,
  query: MongodbDiscovery,
): Promise<MongodbCatalog> {
  const { collection } = MongodbDiscoverySchema.parse(query);
  return withMongodb(secret, false, async (db, signal) => {
    const collections: string[] = [],
      fields = new Set<string>();
    if (!collection) {
      for await (const { name } of db.listCollections(
        {},
        {
          authorizedCollections: true,
          nameOnly: true,
          signal,
          maxTimeMS: 4000,
        },
      )) {
        if (MongodbDiscoverySchema.safeParse({ collection: name }).success)
          collections.push(name);
        if (collections.length >= 200) break;
      }
    } else {
      for await (const doc of db
        .collection(collection)
        .find({}, { signal, maxTimeMS: 4000, limit: 10, batchSize: 1 }))
        fieldPaths(doc, fields);
    }
    return {
      database: db.databaseName,
      collections: collections.sort(),
      fields: [...fields].sort(),
    };
  });
}
