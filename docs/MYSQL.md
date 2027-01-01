# MySQL actions

Use the **MySQL** node to work with an external MySQL 8.4 database. The platform still stores workflows and execution state in PostgreSQL. Actions require no scheduler configuration. For event-driven runs, configure the scheduler as described in [MySQL Trigger](MYSQL_TRIGGER.md).

## Set up a connection

1. Provision a dedicated non-root user with SELECT on the necessary tables. For structured writes grant only the additional operations required. Avoid grants for FILE, routines, temporary tables, administrative actions and unrelated schemas. Use InnoDB tables without triggers that cause external or nontransactional effects.
2. Configure identical `WORKFLOW_CREDENTIAL_KEYS` and `WORKFLOW_MYSQL_TARGETS` on the API and workers. Use trusted DNS names and certificates trusted by the runtime. A read-only profile looks like this.

```dotenv
WORKFLOW_MYSQL_TARGETS=[{"id":"reporting","host":"mysql.example.internal","port":3306,"database":"sales","user":"report_reader","tls":"verify-full","allowWrites":false,"allowQuery":false}]
```

3. Deploy the updated services and apply the registered TypeORM migration `1797740000000` before creating credentials. Downgrade is blocked while any MySQL credential rows remain, including revoked ones.
4. In Credentials add **MySQL**, supply the profile ID and password separately, then test the connection. The vault stores the encrypted `targetId:password`. Keep passwords out of profiles, workflows and logs. A connection test runs SELECT 1 from the API. Confirm worker network access separately with a published read.
5. Open **Templates → MySQL order lookup**. Choose the credential and adjust the database, table and columns to match your data. It maps the manual input's customerId to customer_id and returns up to ten orders sorted by descending id. Publish and run against test data. The builder can display recorded results without issuing a live query.

Profiles default to verified TLS, port 3306 and both optional permissions off. Use a maximum of 32 unique IDs. For isolated local fixtures only, `WORKFLOW_ENV=local` permits `"tls":"disable"`. When authentication needs an RSA key, supply the trusted public PEM as `serverPublicKey` with JSON-escaped newlines. Automatic key retrieval is disabled. A pinned authentication key does not encrypt query traffic. Never use this local mode for real data.

## Operations

Use simple identifiers up to 63 characters, starting with a letter or underscore. Structured operations use only the profile database. Values can be strings, finite numbers, booleans or null. Fixed JSON, an expression returning the expected shape, or a mapping for structured parameters are supported. Identifiers and SQL text stay static.

| Operation | Example parameters                           | Behavior                                                                                                                                                                                      |
| --------- | -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Select    | `{"customer_id":42,"deleted_at":null}`       | Equality filters joined with AND. Null uses IS NULL. Use an empty object for all rows. Choose columns, sort direction, limit and offset (0–1,000,000). Sort on a unique key for stable pages. |
| Insert    | `{"id":7,"status":"new"}`                    | One row.                                                                                                                                                                                      |
| Update    | `{"set":{"status":"paid"},"where":{"id":7}}` | Requires nonempty updates and filters.                                                                                                                                                        |
| Upsert    | `{"id":7,"status":"paid"}`                   | Set key columns to id. Any unique index can trigger an update. Listed key columns are excluded from changes.                                                                                  |
| Delete    | `{"id":7}`                                   | Requires a nonempty filter.                                                                                                                                                                   |
| SQL query | `[42]`                                       | Example SQL is `SELECT id, status FROM orders WHERE customer_id = ? ORDER BY id DESC`. Bind one scalar per placeholder, up to 64. Use a JSON array or an expression returning one.            |

Writes require `allowWrites`. The adapter checks the table engine under a metadata lock and rolls back on warnings or excess affected rows. Updates and deletes stop at one over the configured limit. Upserts report at most one row. External commits cannot be undone by cancelling a workflow. Inspect the target after uncertain failures before rerunning.

Custom queries require `allowQuery` and a trusted author. They run as a single prepared SELECT in a read-only transaction wrapped by an outer row limit. Give expressions unique column aliases. Bind string literals. Comments, quoted strings, variables, file operations and multiple statements are rejected. The SQL checks are conservative syntax guards. Database permissions determine which tables, schemas, functions and metadata custom queries can access. Prefer a separate restricted read account. Custom query sessions are discarded.

## Bounds and diagnostics

- Results have shape `{rowCount, rows}` on port out. Writes return an empty rows array. Limits are 1–500 rows, 64 result columns and 60,000 bytes each for serialized parameters and returned rows. Avoid large blobs and wide projections. The driver buffers results before the serialized size check. BIGINT, decimal and date values can arrive as strings.
- Per process, pools are keyed by the full connection including password. Up to 32 pools allow three connections each. Saturation fails promptly. Connect timeout is four seconds. The session requests five-second SELECT and two-second lock limits and the adapter closes the connection after seven seconds of transaction work.
- API routes under `/playground/credentials/:id/mysql` accept POST. Send `{}` to `test` for `{connected:true}`. Send `{}`, `{"schema":"sales"}` or `{"schema":"sales","table":"orders"}` to `catalog` to list databases, tables or columns. The response contains names and a truncated flag, capped at 200 suggestions. Invalid grants, invalid targets and driver failures return a generic 400.
- Check profile spelling, the credential revision, server permissions and TLS trust on both services. Workflow history stores returned data. Select only the fields needed. Preview execution, automatic retries and replay are disabled for this node.

## Verification

Run `bash scripts/test-mysql.sh` with Podman or set `WORKFLOW_E2E_ENGINE=docker`. It starts isolated MySQL 8.4 and PostgreSQL 17 containers, uses generated credentials and invokes the real API and in-process leased worker processor. It stops only its own containers. Run `bash scripts/test-postgres.sh` for adapter and migration regressions. The isolated browser test is `apps/web/e2e/mysql.spec.ts`.
