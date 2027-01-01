# MongoDB Trigger

Start a workflow when a document is inserted, updated, replaced or deleted in one collection. The scheduler reads MongoDB change streams and workers execute the published workflow. Existing documents are skipped. Use [MongoDB actions](MONGODB.md) for queries or backfills.

## Connect a source

Use a replica set with an accessible primary or a reachable mongos. A standalone MongoDB server supports actions only. The adapter connects directly to one approved endpoint without SRV discovery or automatic host failover. Give the account find and changeStream privileges on the collection and authenticate it in the target database.

Apply migration `StreamSubscriptions1797760000000` at API startup. Configure matching `WORKFLOW_MONGODB_TARGETS` profiles and credential keyrings on API and scheduler. Include the same profiles on workers that use MongoDB actions. Use verified TLS outside local development. Keep passwords out of profiles, nodes and exports.

## Local Podman walkthrough

The optional [Compose overlay](../compose.mongodb-stream.yaml) creates a separate single-member replica set, internal to the Compose network. It uses the named volume `mongo-stream-data` and leaves the standalone demo alone.

1. In the ignored local `.env`, set `COMPOSE_FILE=compose.yaml:compose.mongodb-stream.yaml` on Linux. If you already use overlays, append `:compose.mongodb-stream.yaml` to the list.
2. Set `STREAM_ADMIN_PASSWORD` and `STREAM_READER_PASSWORD` to different random values in that file. Generate each privately with `openssl rand -hex 32`. The demo creates users on first startup. Changing an environment variable later does not rotate their database passwords.
3. Append this object to the existing `WORKFLOW_MONGODB_TARGETS` JSON array. Keep any existing profiles and use unique IDs.

   ```json
   {"id":"stream_demo","host":"mongodb-stream","database":"sales","user":"orders_reader","tls":"disable"}
   ```

4. Run `./scripts/podman.sh` and check `./scripts/podman.sh ps`. In Credentials create a MongoDB credential with target ID `stream_demo` and the reader password. Use the reader account for the workflow.
5. In Templates choose **Watch MongoDB orders**. Open **Watch orders**, select the credential and keep **Document inserted** and collection `orders`. The example preview uses synthetic data. Save, publish and open **Manage triggers** in Workflows. Activate the published MongoDB version.
6. After activation, insert a synthetic order from the demo container.

   ```sh
   ./scripts/podman.sh exec -T mongodb-stream mongosh --quiet --eval '
     db.getSiblingDB("admin").auth("demo_admin",process.env.STREAM_ADMIN_PASSWORD);
     db.getSiblingDB("sales").orders.insertOne({customer_id:42,paid:true})'
   ```

7. Allow a scheduler tick and worker dispatch. Check Executions for the new run and inspect the output. Refresh stream status in Manage triggers and deactivate there when finished.

## Filters and data

Use `{}` for all events of the chosen type or a JSON object like `{"paid":true,"shipping.country":"GB"}`. Up to 20 equality conditions must all match. Each path allows up to six segments. Values are strings, numbers or booleans. Operators, arrays and nested objects are unsupported. The `_id` condition checks the document key. A string does not match a BSON ObjectId. Deletes support only an optional scalar `_id` condition.

Read `$json.body.type` and `$json.body.data`. Data includes database, collection, operationType, documentKey and fullDocument. Use `$json.body.data.fullDocument.customer_id` for the demo. Updates also include updateDescription. MongoDB's updateLookup can return a later document state or null if it disappeared. Deletes return null for fullDocument. Use documentKey for identity. BSON values use the action adapter's tagged JSON format. The normalized change body is limited to 60,000 bytes. Choose collections whose contents can safely be stored in workflow history.

## Activation and recovery

POST `/playground/workflows/:id/webhook` with the current revision, `action` set to `activate`, `mongodb` set to true and the expected activeVersionId (null for first activation). The API establishes a starting checkpoint during activation. A change racing that initial read may become the starting point. Wait for activation to succeed before sending test events. Deactivate with the current revision, action `deactivate` and the active version ID.

Each scheduler lease opens a bounded stream session using the same pipeline and the stored resume token. It reads up to 50 events with a three-second loop budget and closes the cursor. Delivery latency includes scheduler and queue time. The platform stores the source-bound checkpoint internally in PostgreSQL alongside event admission in one transaction. Duplicate deliveries are identified by namespace and change token. Make downstream writes idempotent because worker retries can repeat side effects.

- **Delayed** — Check target reachability, TLS, grants, credential validity and document size. Failed batches back off without moving the checkpoint. A permanently oversized event can block later changes.
- **Paused** — An invalid checkpoint, changed source, invalidation or lost oplog history can prevent safe resumption. Check the last successful delivery and reconcile missing data separately. Deactivate and reactivate only when ready to start from a new checkpoint. This discards the old checkpoint and does not replay the gap.
- **Downgrade** — Deactivate streams before reverting the migration. The database rejects a downgrade while a stream remains registered.

## Verification

Run `bash scripts/test-mongodb.sh` for disposable MongoDB and PostgreSQL coverage. After a production web build, run `bun run --cwd apps/web test:e2e mongodb.spec.ts` with the browser prerequisites in the [project guide](PROJECT_CONTEXT.md). This starts isolated services including the scheduler and worker.
