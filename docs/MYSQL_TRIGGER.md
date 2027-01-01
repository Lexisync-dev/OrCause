# MySQL Trigger

The scheduler polls one approved MySQL table. Each new cursor position queues a run of the activated workflow version. Workers receive the row in the integration event envelope. No incoming HTTP endpoint, binlog access or new platform migration is required.

## Try the template

1. Follow [MySQL setup](MYSQL.md). Set identical `WORKFLOW_MYSQL_TARGETS` and credential keys on the API and scheduler. Include workers if the workflow also uses MySQL actions. Check local Compose overrides. An override scoped to the API and worker leaves the scheduler without a target. Grant SELECT on the whole source table to a dedicated user. Keep writes and custom SQL off for polling.
2. Choose **Watch MySQL orders** in Templates and open the trigger. Select the saved MySQL connection. The template uses `sales.orders` with key `id`. Choose your database and table and verify the suggested key. Example events use synthetic values.
3. Choose **New rows** for monotonically increasing integer keys. **New or updated rows** requires a non-null TIMESTAMP or UTC DATETIME that advances on every change. Prefer microsecond precision and an index on the timestamp and primary key. The session uses UTC. A DATETIME value is assumed to already be in UTC.
4. Choose **Changes after first poll** to skip the initial snapshot. Changes between activation and the first successful check may also be skipped. **Include existing rows** starts at the beginning and can launch many real runs. For a small read-only demo choose this option with a harmless workflow.
5. Choose an interval of 10–86,400 seconds (default 60). Save, publish and activate in trigger settings or from **Manage triggers** in the library. Inspect the last check, next check, last event and any failures. Deactivate before switching pinned versions.

### Disposable example

Only run this in an empty disposable database as the source owner. Grant the polling user SELECT separately.

```sql
CREATE TABLE sales.orders (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  status VARCHAR(32) NOT NULL,
  updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)
    ON UPDATE CURRENT_TIMESTAMP(6),
  INDEX by_change (updated_at, id)
) ENGINE=InnoDB;
```

After the baseline, insert a row with `INSERT INTO sales.orders(status) VALUES ('pending')`. Wait for delivery before using `UPDATE sales.orders SET status='paid' WHERE id=1` to see both states in change mode.

## Contracts

- The `mysqlTrigger` node has one output, `out`. Its string settings are credentialId, schema (the approved database), table, key, event (`insert` or `change`), timestamp, start (`latest` or `existing`) and interval.
- POST `/playground/credentials/:id/mysql/catalog` with `{"schema":"sales","table":"orders","polling":true}` to inspect the primary key and eligible timestamps. Select a readable base table with one declared integer primary key, at most 64 visible columns, no invisible columns and simple identifiers. Composite keys and views are unsupported. Discovery and every poll check the source. Activation checks the pinned configuration and grant. A successful login alone does not verify the source.
- POST `/playground/workflows/:id/webhook` with `{"action":"activate","mysql":true,"revision":1,"activeVersionId":null}` using the current revision. To deactivate send action `deactivate`, the current revision and active version ID, omitting the mysql flag.
- Downstream expressions can use `{{ $json.body.data.row.status }}`. The body contains provider `mysql`, type `insert` or `change`, and data with schema, table and row. BIGINT values are strings. The selected change timestamp uses UTC microseconds. The entire row is persisted in execution history. Avoid sources containing sensitive fields. Oversized rows (over 60,000 serialized bytes) or invalid events stop the page.

## Checkpoints and limitations

The scheduler claims a 30-second lease, performs a read outside the platform transaction and checks ownership, activation and credential revision before committing the cursor and runs together. Each page admits up to 50 rows. A 51st row signals a backlog and schedules another check after ten seconds. The first latest-mode read records the maximum key or timestamp/key pair, including an empty baseline. The cursor preserves integer precision and uses the primary key to break timestamp ties.

A failed read, lost lease or changed credential cannot advance the checkpoint. Check target configuration, privileges and schema if polling is delayed. Correct the source to resume after backoff. A changed host, port, user, database, table or cursor definition changes the source identity. Deactivate and reactivate deliberately to establish a new baseline. Re-scanning a previously admitted position for the same workflow and source is deduplicated, even after a version change. External side effects still need idempotency.

Polling sees the latest visible row only. Deletes, late commits below the watermark, reused IDs, intermediate updates and non-advancing timestamps can be missed. Avoid updating the watched timestamp from the same workflow unless the resulting loop is explicitly controlled.

Run `bash scripts/test-mysql.sh` for isolated API, scheduler logic and leased worker tests. After building the web app, run `bun run --cwd apps/web test:e2e mysql.spec.ts` for a browser check using isolated MySQL, PostgreSQL, Redis, scheduler and worker services.
