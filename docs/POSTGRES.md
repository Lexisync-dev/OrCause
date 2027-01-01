# PostgreSQL workflow actions

Use this node to access an external PostgreSQL database through a saved credential. Start with a disposable database and a role that can read only the views or columns needed by the workflow. Results become workflow data visible in run history.

To start runs from database changes, see [PostgreSQL Trigger](POSTGRES_TRIGGER.md). Include the same approved profiles and key ring on the scheduler.

## Connect a database

1. Configure the existing credential vault key ring on API and worker. On both services set the same approved profiles. The default empty list disables new connections. For example, in the local environment file use the following single line, substituting your database details.

```dotenv
WORKFLOW_POSTGRES_TARGETS=[{"id":"reporting","host":"db.example.org","port":5432,"database":"sales","user":"report_reader","tls":"verify-full","allowQuery":false,"allowWrites":false}]
```

2. Deploy API, worker and web together. Let the platform run its registered TypeORM migration `PostgresCredential1797730000000`. It extends the credential kind constraint. Downgrade fails while any PostgreSQL credential exists, including revoked records. No migration runs on the external database.
3. In **Credentials**, add **PostgreSQL**, enter a display name, the approved target ID (`reporting`) and the role password. Test the saved connection. The test runs `SELECT 1` and does not establish table privileges. Rotate or revoke through Credentials. Rotation requires the target ID again. Revocation blocks subsequent credential resolution but cannot recall an in-flight statement.
4. Open **Templates → PostgreSQL order lookup**. Choose the saved connection. The example maps a manual input of `{"customerId":42}` to `customer_id` and reads `id, status` from `public.orders`, ordered by descending ID, up to ten rows. Adjust the schema and column names to match your data, save, publish and run on a worker. Use the recorded output from History for previews. Editing and draft tests never execute this node.

Profiles accept up to 32 unique IDs. Use a hostname reachable from both containers. TLS defaults to `verify-full` and requires a trusted certificate for the host. Only local mode permits `"tls":"disable"`. The platform database name and login are rejected. Keep the target separate and restrict network access. Treat IDs as stable bindings and use a new ID when changing destinations. Passwords belong only in Credentials. The vault encrypts the target ID and password together. The workflow stores a credential ID.

## Configure operations

Use simple identifiers up to 63 ASCII characters starting with a letter or underscore. Structured operations quote identifiers and bind values. Fixed parameters are JSON. Expressions must resolve to the same shape. Field mapping builds objects for structured operations. Filters combine equalities with AND and translate null to IS NULL.

| Operation | Parameters example                           | Behavior                                                                                                                                                      |
| --------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Select    | `{"customer_id":42}`                         | Use `{}` for no filters. Set projection and sort separately.                                                                                                  |
| Insert    | `{"id":7,"status":"new"}`                    | Insert one row.                                                                                                                                               |
| Update    | `{"set":{"status":"paid"},"where":{"id":7}}` | Both objects must be nonempty.                                                                                                                                |
| Upsert    | `{"id":7,"status":"paid"}`                   | Configure a matching unique key such as `id`. Include all key fields and a non-key field.                                                                     |
| Delete    | `{"id":7}`                                   | Requires a nonempty filter.                                                                                                                                   |
| SQL query | `[42]`                                       | Use a single SELECT such as `SELECT id FROM public.orders WHERE customer_id = $1`. Only the parameter array can be dynamic, for example `{{ $json.params }}`. |

Enable `allowWrites` only for approved write roles. Enable `allowQuery` separately for trusted authors. Custom SQL accepts up to 8,192 characters and runs via a read-only cursor. This still permits calls to functions accessible to the role. Restrict function execution and access to sensitive data at the database. Never give the role administrative privileges.

## Limits and execution semantics

- Use at most 64 scalar fields or positional parameters. Values can be strings, finite numbers, booleans or null. Parameter JSON and returned row JSON each have a 60,000-byte budget. Results allow up to 64 uniquely named columns. Project small columns since the byte check happens after fetching.
- The output port `out` contains `{rows, rowCount}`. Reads fetch at most the row limit (default 50, range 1–500). Writes return an empty rows array and the affected count. An over-limit write aborts the transaction. The limit does not bound trigger work or cascading effects.
- Each operation uses a separate transaction with a five-second statement timeout and a two-second lock timeout. Pools allow three clients per profile and password, up to 32 pools per process. Failed sessions and custom SQL sessions are discarded.
- Automatic node retries and replay are disabled. A crash after external commit can leave an uncertain outcome. Check the target before rerunning. Prefer a unique business key with upsert for repeatable operations.

## API and verification

The authenticated workspace API accepts POST requests under `/playground/credentials/:id/postgres`. The `/test` endpoint returns `{"connected":true}`. Send `{}`, `{"schema":"public"}` or `{"schema":"public","table":"orders"}` to `/catalog` for schemas, tables or columns. It returns `{names,truncated}` with up to 200 visible names. Both return HTTP 200 on success and generic HTTP 400 errors for connection failures.

Run `bash scripts/test-postgres.sh` with Podman or set `WORKFLOW_E2E_ENGINE=docker` for Docker. It creates two disposable PostgreSQL 17 instances with generated passwords, exercises migrations, API and leased worker processing, and removes the instances on exit. The external fixture uses local plaintext transport. Verify TLS separately against an approved staging target.
