# MongoDB actions

Use **MongoDB order lookup** from Templates to read `orders` for a numeric `customer_id`. Change the sample customer, projection and sort for your data. Add a connection, save, publish and run. The action requires a leased worker. Test, automatic retries and replay are disabled. A manual rerun can repeat a write.

## Setup

1. Apply platform migration `1797750000000` at API startup. Use the same credential keyring on API and worker. Both processes need the same approved profiles. The scheduler needs no MongoDB access.
2. Set `WORKFLOW_MONGODB_TARGETS` to a JSON array. Use a dedicated login authenticated in the target database with only the necessary collection grants.

```json
[
  {
    "id": "reporting",
    "host": "mongo.example.internal",
    "port": 27017,
    "database": "sales",
    "user": "orders_reader",
    "tls": "verify-full",
    "allowWrites": false
  }
]
```

3. Restart API and workers after configuration changes. In Credentials choose MongoDB, enter the target ID and password, then test the connection. The encrypted vault value is `targetId:password`. Workflow versions store the credential UUID. Revocation blocks subsequent resolution. A successful ping confirms authentication, but collection privileges require a separate check.

Use a directly reachable server with a trusted certificate. Port 27017 and verified TLS are defaults. Only local mode permits `"tls":"disable"`. No URI input, SRV discovery, automatic failover or arbitrary commands. Keep admin, config and local databases out of profiles. Each process caches up to 32 clients with three pooled application connections each. Rotation changes the pool key.

## Inputs and results

Use fixed JSON, a whole-value expression such as `{{ $json.filter }}`, or mapped fields. Mappings produce objects. For arrays use JSON or an expression. The compiler checks dynamic values again on execution. The inspector shows up to five documents from a recorded result.

| Operation                     | Example input                                                    | Result under out                                     |
| ----------------------------- | ---------------------------------------------------------------- | ---------------------------------------------------- |
| find, findOne                 | `{"order.total":{"$gte":100}}`                                   | documents and documentCount, at most one for findOne |
| count                         | `{"paid":true}`                                                  | count across all matches                             |
| insertOne                     | `{"id":7,"paid":false}`                                          | insertedCount                                        |
| insertMany                    | `[{"id":8},{"id":9}]`                                            | insertedCount                                        |
| updateOne, updateMany, upsert | `{"filter":{"id":7},"set":{"order.shipped":true}}`               | matchedCount, modifiedCount, upsertedCount           |
| deleteOne, deleteMany         | `{"id":7}`                                                       | deletedCount                                         |
| aggregate                     | `[{"$group":{"_id":"$customer_id","total":{"$sum":"$amount"}}}]` | documents and documentCount                          |

Filters combine fields with AND. Supported comparisons are direct equality, `$eq`, `$ne`, `$gt`, `$gte`, `$lt`, `$lte` and `$in` with up to 100 scalar values. Use `{"$oid":"507f1f77bcf86cd799439011"}` and `{"$date":"2026-01-01T00:00:00.000Z"}` for typed values. Long and Decimal128 results use string-valued Extended JSON tags. Unsupported BSON types can fail a read. Project them out.

Find accepts a projection like `{"status":1,"_id":0}`, a sort like `{"created":-1}` and offsets up to one million. The compiler adds an _id tie-breaker. Concurrent edits can shift pages. Pipelines accept 1–12 stages using `$match`, `$sort`, `$project` with inclusion/exclusion flags, `$skip`, `$limit` or `$group` with field or null keys and sum, average, min or max accumulators. No JavaScript or cross-collection stages. Disk spill is disabled.

## Operational limits

- The document limit defaults to 50 and ranges from 1 to 500. The input and returned document array each have a 60,000 byte budget. Operations use a 5 second server budget and a 10 second abort signal. Index your filters and sorts.
- Enable writes only with explicit `allowWrites:true` and corresponding database grants. Updates and deletes require a direct non-null equality condition. Use a unique index for upserts. Mutations compare strings using simple binary collation. Multi-document updates and deletes preselect IDs within the document and byte limits, then recheck the filter against those IDs. Use collections with unique immutable IDs. These operations are not transactional. Concurrent changes, timeouts and ordered insert errors may leave partial results. Inspect the target before rerunning.
- POST `/playground/credentials/:id/mongodb/test` checks connectivity. POST `/playground/credentials/:id/mongodb/catalog` with `{}` lists the approved database and up to 200 authorized collection names. With `{"collection":"orders"}` it samples up to ten documents and returns up to 200 simple field paths without values. Field names may themselves be sensitive. Samples are incomplete and read permission is required.

Run `bash scripts/test-mongodb.sh` with Podman or set `WORKFLOW_E2E_ENGINE=docker`. It uses disposable PostgreSQL 17 and MongoDB 8 containers and synthetic credentials. The browser test in `apps/web/e2e/mongodb.spec.ts` covers builder setup separately.
