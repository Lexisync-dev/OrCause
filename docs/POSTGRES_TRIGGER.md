# PostgreSQL Trigger

Poll a readable PostgreSQL table for new rows or changes. Each accepted row queues one run of the pinned workflow version. The existing scheduler performs the reads, and workers process the runs. No external triggers, logical replication, public webhook endpoint or new platform migration are required.

## Try it

1. Follow [PostgreSQL setup](POSTGRES.md). Give API and scheduler identical `WORKFLOW_POSTGRES_TARGETS` and credential keys. Include the worker if using PostgreSQL actions. Check local Compose overrides too. Only the scheduler needs to reach the source for polling, while API connectivity enables discovery. The account needs schema usage and SELECT on the whole table. Leave custom SQL and writes disabled.
2. Use **Watch PostgreSQL orders** in Templates. Choose a saved connection, schema, table and the single integer primary key. Check that the inspector verifies the columns. The example event uses synthetic values and starts no runs. Connection test alone only checks the login.
3. Choose **New rows** for an increasing smallint, integer or bigint key. For **New or updated rows**, select a non-null timestamptz column that advances on each insert and update. Index the timestamp and key together for large tables. The source application is responsible for updating the timestamp.
4. Choose the start policy. **Changes after first poll** records the current maximum on the first successful check and skips older rows. Changes between activation and this check may be skipped. **Include existing rows** scans the table from the beginning. This can launch many real runs. Use a small synthetic table first.
5. Set an interval of 10–86,400 seconds (default 60). Save, publish and activate from the inspector settings or **Manage triggers** in the library. Check the pinned version and last check time. For a read-only demo with existing orders use **Include existing rows**. Inspect executions and deactivate when finished.

## Example

Use this optional fixture only in an empty disposable external database, with the configured role granted SELECT by its owner.

```sql
CREATE TABLE public.orders (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  status text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX orders_changes ON public.orders (updated_at, id);
```

After the first successful poll, insert an order as the source application. Wait for a run before updating it to observe both states in change mode.

```sql
INSERT INTO public.orders (status) VALUES ('pending');
UPDATE public.orders SET status = 'paid', updated_at = clock_timestamp() WHERE id = 1;
```

Read `{{ $json.body.data.row.status }}` downstream. The event uses the integration envelope with provider `postgres`, type `insert` or `change`, and data containing schema, table and row. Bigint keys arrive as strings. The change timestamp uses UTC microseconds. A change event may represent an insert. It contains the latest visible values only.

## Delivery and failure behavior

- The scheduler claims a 30-second lease, checks the credential, reads outside the platform transaction and checks the lease, version and credential revision again before committing. It stores up to 50 events, queued runs and the next cursor atomically. Pending dispatch is retried. Backlogs schedule another check after ten seconds.
- A new-row cursor compares the primary key. A change cursor compares timestamp and key together. Equal timestamps across different keys are supported. Out-of-order commits, late records below the watermark, repeated changes at the same timestamp, intermediate updates and deletes can be missed. Use a durable change log when every transition matters.
- The cursor survives scheduler restarts. To change the pinned version deactivate and reactivate. Deactivation removes the cursor. Event identities survive activation changes for the same workflow, source and cursor position. Reprocessing a known key in insert mode skips it even if the payload changed. Keep source profiles stable. A changed destination with a saved cursor requires reactivation.
- Failed reads leave the cursor unchanged. Retry delay starts at 15 seconds and doubles up to one hour, respecting longer configured intervals. The inspector reports failed checks and the next attempt. Check target configuration, credential status, primary key, timestamp and row sizes. Inspect `integration.poll` with mode `postgres`. No raw SQL, connection passwords or rows are included in these metrics.
- Every selected row enters workflow history. Use a dedicated table containing only data safe to retain. Avoid large values. Rows above 60,000 serialized bytes or invalid event data can block page admission. Avoid writing back to a watched table in a way that repeatedly triggers the workflow. Make downstream actions idempotent.

## API and tests

Request column metadata with POST `/playground/credentials/:id/postgres/catalog` and `{"schema":"public","table":"orders","polling":true}`. The response adds `source.key` (null when unsupported) and `source.timestamps`. Activate with POST `/playground/workflows/:id/webhook` and `{"action":"activate","postgres":true,"revision":2,"activeVersionId":null}`, using the current revision. GET the same path for subscription status. Deactivate with `action` set to `deactivate`, the current revision and pinned activeVersionId, omitting the postgres flag.

Run `bash scripts/test-postgres.sh` for isolated PostgreSQL integration tests. After building the web app run `bun run --cwd apps/web test:e2e postgres.spec.ts` with the local test browser configured for scheduler and worker coverage.
