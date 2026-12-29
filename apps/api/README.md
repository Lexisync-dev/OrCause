# API reference

Run `bun run --cwd apps/api dev` with PostgreSQL running. Local development exposes [Swagger UI](http://localhost:3001/docs) and the [OpenAPI JSON](http://localhost:3001/docs/openapi.json). Production disables both routes.

Generate the module, class and dependency reference with `bun run --cwd apps/api docs`. Open `apps/api/documentation/index.html` in a browser. The generated directory stays out of Git and the build context.

## Environment and access

Local Compose binds published ports to loopback and sets `WORKFLOW_ENV=local`. Keep local development private. In deployment set `WORKFLOW_ENV=production` for the API and web app, use HTTPS, and inject `WORKFLOW_TOKEN` into the API only. Generate at least 32 random bytes and encode as hex. The optional `WORKFLOW_READ_TOKEN` must differ from the write token. Tokens are scoped to the current single workspace.

API clients send `Authorization: Bearer <token>`. The read credential permits GET and HEAD only. The write credential permits graph edits and execution commands as well. GET /health is public. The web app accepts an HTTP Basic login with username `workflow` and the token as password. Its server-side requests forward the caller's credential to the API.

The API accepts JSON request bodies up to 256 KiB. Unknown DTO fields are rejected. Error responses contain `statusCode` and `message`. Validation errors use HTTP 400, missing or invalid tokens 401, read-only writes 403, stale revisions 409 and oversized requests 413.

## Workflow operations

Create and save accept optional [canvas annotations](../../packages/contracts/src/workflows/annotations.ts). Opening a workflow returns the array. Omitting it on save preserves annotations and prunes references to removed nodes. Send `[]` to clear them. A version can hold up to 40 notes and groups combined. Notes hold up to 2,000 characters of plain text. Groups have titles up to 80 characters and reference at least two existing nodes. Groups can be disjoint or nested by strict containment of member IDs. Identical membership and partial overlap are invalid. Optional `extraWidth` and `extraHeight` each accept 0–2,000 canvas units of space beyond the fitted frame. When pruning makes two frames identical, the more specific original group survives. Keep annotations out of preview and execution requests.

- List, create, open and save with `/playground/workflows` and `/playground/workflows/:id`. Supply the latest revision when saving or publishing.
- Fetch up to 12 current workflow thumbnails with `GET /playground/workflows/thumbnails?ids=<uuid>,<uuid>`. Results include workflow ID, revision, node IDs, kinds, positions and connections. Archived workflows are excluded.
- Publish with `POST /playground/workflows/:id/publish`. Start a manual or one-off schedule run with `POST /playground/versions/:id/runs`.
- Inspect history with `GET /playground/workflows/:id/runs`. Append `/:runId` for node details and `/cancel`, `/retry` or `/rerun` for POST commands.
- Preview a graph with `POST /playground/execute`. Preview writes roll back.
- Fetch node definitions from `GET /api/v1/nodes`.

## Human Approval

Local requests use the server-assigned actor `local`. In production, set [WORKFLOW_APPROVERS](../../docs/HUMAN_APPROVAL.md#who-can-decide) on the API to map distinct reviewer tokens to existing user UUIDs. Reviewers require current owner or editor membership in the workspace. They can read workspace data and decide pending reviews. Neither the shared write token nor the read token can decide.

- `GET /playground/approvals/access` returns `{canDecide: boolean}`.
- `GET /playground/runs/:id` exposes `wait.approval` with the ID, question, expiry and optional decision during a review. Run detail includes `nodes[].approval`.
- `POST /playground/runs/:id/approvals/:approvalId` accepts a `decision` of `approved` or `rejected` and optional `comment` up to 500 characters. The server supplies the actor and timestamp. HTTP 200 with `{"accepted":true}` confirms persistence. Closed reviews return 409. See [decision and resumption](../../docs/HUMAN_APPROVAL.md#api-and-persistence).

## Execute Sub-workflow

`GET /playground/sub-workflows` returns an array of `{workflowId, name, versionId, versionNo}` for published manual versions in the current workspace. Archived workflows are excluded. Save the UUID as `config.versionId` on a `subWorkflow` node. Publication checks availability, cycles and nesting limits. Use the existing version run endpoint. Preview execution rejects calls.

Run status, summaries and details expose `wait: {nodeKey, childRunId}` while waiting for a child. The timed variant still has `resumeAt`. A child includes `parent: {runId, versionId, nodeKey}`. Parent run detail exposes `nodes[].child` with `runId`, `workflowId`, `versionId` and `status` for accessible children. Open the child with `GET /playground/workflows/:workflowId/runs/:runId`. See [execution and cancellation](../../docs/SUB_WORKFLOWS.md).

## Naming conventions

- Use kebab-case for folders and file names. Keep plural feature names for collection endpoints, such as `workflows/workflows.controller.ts`, and use `health` for the health check.
- Name Nest classes in PascalCase with the matching file suffix. For example, `WorkflowDraftService` lives in `workflow-draft.service.ts`. Reserve `.service.ts` for injectable providers.
- Put request classes in the owning module’s `dto/` directory. Use the `Dto` suffix and `.dto.ts` files. Keep shared graph DTOs in `common/dto/`.
- Put standalone database reads and locks in `queries/*.query.ts` and transactional writes in `commands/*.command.ts`. Use `.mapper.ts` for response mapping and `.validation.ts` for validation.
- Use camelCase verbs for functions, such as `listRunHistory` and `mapWorkflowVersion`. Distinguish `workflowId`, `versionId` and `runId` in code while preserving public route parameters.
- Name Bun tests `<subject>.test.mjs` and reusable fixtures `<subject>.fixture.mjs`. Keep planning notes in [docs](docs/).

## Credentials

See [key setup and rotation](../../packages/credentials/README.md). Local access is open. Production read tokens can list metadata. Write tokens can also manage secrets. All operations use the server-selected local workspace. The API never returns the secret, key ID or ciphertext.

| Method and path                         | Request                | Success                           |
| --------------------------------------- | ---------------------- | --------------------------------- |
| GET /playground/credentials             | None                   | 200 with `{enabled, credentials}` |
| POST /playground/credentials            | `{name, kind, secret}` | 201 with metadata                 |
| PUT /playground/credentials/:id         | `{revision, secret}`   | 200 with updated metadata         |
| POST /playground/credentials/:id/revoke | `{revision}`           | 200 with revoked metadata         |

[Metadata](../../packages/contracts/src/credentials.ts) contains ID, name, kind, revision, creation and update timestamps and nullable revocation time. Names are trimmed to 1–80 characters. Use 1–4096 printable non-space ASCII characters for `apiKey` and `bearer`. A dedicated `webhook` secret requires 32–4096 characters. Unknown fields fail validation. Invalid input returns 400. Missing, stale and revoked targets return 409. Creation and replacement without a configured keyring return 503.

## HTTP Request node

`GET /playground/http-targets` returns `{targets}` with the operator-approved method, URL, credential ID, kind and response mode. Read access follows the existing guard. The [node configuration](../../packages/node-definitions/src/integrations/http-request.ts) uses strings for method, url, credentialId, valueMode and value. Drafts may lack a destination. Publishing requires a matching approval and a usable referenced credential. Preview returns 400 for workflows containing external actions. See [HTTP setup](../../packages/nodes/readme.md#http-request).

## Webhook Trigger

See [setup and example requests](../../docs/WEBHOOK_TRIGGER.md) and the [delivery contract](../../packages/triggers/README.md#api-and-delivery-semantics). Manage a saved workflow with GET and POST on `/playground/workflows/:id/webhook`. The [action contract](../../packages/contracts/src/webhooks.ts) requires the latest revision and observed active version. Use listen or stop for a test sample and activate or deactivate for production delivery. Publish before activating.

Only the two webhook ingress methods use `X-Webhook-Secret` instead of the platform bearer token. GET and POST on `/webhooks/:scope/:id` accept the configured method with `scope` equal to test or live. Live delivery also requires `X-Event-Id`. The default response is 202. A live workflow with [Respond to Webhook](../../docs/WEBHOOK_TRIGGER.md#respond-to-webhook) waits up to 10 seconds after dispatch for a custom JSON reply. In production set `WORKFLOW_WEBHOOK_BASE_URL` to the externally reachable HTTPS API base. Webhook workflows reject direct version runs and temporary execution previews. Explicit reruns remain available.

## Wait for Webhook

`POST /webhooks/resume/:id` accepts one JSON object with the node's current `X-Webhook-Secret`. A valid callback returns 202 and `{"accepted":true}` after storage. The scheduler and worker resume the existing run. Read `wait.callback` on run status or history for the URL, expiry and receipt time. See [examples and error responses](../../docs/WAIT_FOR_WEBHOOK.md#api-and-storage).

## Schedule Trigger

[Setup and timing](../../docs/SCHEDULE_TRIGGER.md) · [Contract](../../packages/contracts/src/schedules.ts)

Use `GET /playground/workflows/:id/schedule` for status and POST on the same path for changes. Both return 200 with nullable `activeVersionId`, `activeVersionNo`, `nextAt`, `lastScheduledAt`, `lastStartedAt` and `lastRunId`. Production requires read access for GET and write access for POST.

Send `{"action":"activate","revision":2,"activeVersionId":null}` for a first activation on saved revision 2. Use `deactivate` to stop. Always supply the current revision and observed active ID or null. Stale state, an unpublished latest version or a conflicting live webhook returns 409. Direct version runs use manual mode and leave the next occurrence unchanged.

### Debugger and workspace operations

All routes below are under `/playground` and use existing workspace access controls.

- `POST runs/:id/continue` accepts `{nodeKey, step?: boolean}` for the current debug hold. Set step to true to pause before the next eligible operation. A timer wait is separate.
- `GET workflows/:id/deliveries` lists up to 20 recent accepted trigger runs. Rejected requests have no run to display.
- `GET credentials/usage` groups references by credential and workflow version with a list of node keys, labels and kinds. It does not resolve secret values.
- `GET runs` returns 30 runs per page. Reuse the same filters and pass the returned `next` run UUID as `before`. Choose `sort=queued|workflow|status|duration` and `direction=asc|desc` (default newest first). Duration includes queue time. Unfinished runs sort last by duration. Optional filters include literal case-insensitive `search` (up to 100 characters of a workflow name or run UUID), `workflowId`, inclusive `from`, exclusive `until`, a run `status` (also accepts `active` for queued, running and waiting or `finished` for terminal runs) and `trigger=manual|schedule|webhook|errorTrigger` from the version that ran.
- `GET analytics?from=...&until=...` uses a UTC interval of at most 93 days with an exclusive upper bound. Node durations are rounded milliseconds from finished attempts, grouped by type. P50, P95 and P99 use continuous percentiles. Daily buckets use run queue dates. Retries count attempts after the first for the same node and run. Individual rankings combine workflow, node key and kind across versions.
- `GET runs` also accepts `nodeKind`, `nodeKey` and `attempt=failed|retry`. A run appears once if a single finished attempt matches all node filters, even if the run ultimately succeeded.
- `POST workflows/:id/templates` accepts `{revision,name,category}`. List with `GET templates`, inspect with `GET templates/:id` and remove with `POST templates/:id/remove`. Review literal configuration and sample data before sharing. Reconnect credentials when importing.

### Conditional debugging and dependency inspection

- `POST /playground/versions/:id/debug` accepts `breakpoints` (unique node keys, up to 40), optional `field` and `equals` strings together, and optional `onFailure` boolean. Empty breakpoints require onFailure. Wait nodes keep timer semantics. One condition applies to all selected nodes. It compares the text of an own top-level scalar on any arriving input, with no expression evaluation. Use unconditional stops for triggers. Avoid credentials or sensitive literals because the condition is persisted.
- A held terminal failure returns `wait.breakpoint` and `wait.failure` as true. Send `{nodeKey, failure: true}` to `POST /playground/runs/:id/continue` to acknowledge it. The leased worker finalizes failure and the normal error handler can then run. A stale regular continuation cannot acknowledge a failure. Cancel instead to cancel the run.
- `GET /playground/dependencies` lists trigger and HTTP bindings for the latest and active workflow versions in this workspace. Rows include workflow, node and version identifiers, source workflow or credential metadata when available, and active, latest and broken flags. The node key and label identify the binding. A broken reference can be missing, revoked or incompatible. No secret values, request bodies or full node configurations are returned.

### Workspace notifications

GET `/playground/notifications?page=0&only=false` returns 40 items per page, the filtered total, and workspace unread and important counts. Set only to true for unread items. POST to the same path with an action of `read`, `unread` or `dismiss` and an event ID in `id`. The `all` action marks every current event read across pages. Receipts are shared in this single workspace. Dismissal hides an event, preserving its source record. Active approval requests link to the run. Opening one leaves it unread for other reviewers. The notice disappears after a decision, cancellation or expiry.

### Workflow library

GET `/playground/workflows/archived` lists archived workflow IDs, names, revisions and archive timestamps. POST `/playground/workflows/library` accepts an action of `archive`, `restore` or `organize` and 1–500 entries containing workflow ID (`id`) and revision. Organization entries also require the complete organization including its independent revision. The [schema](../../packages/contracts/src/workflows/library.ts) rejects unknown fields. One stale entry aborts the batch. Stop active triggers, listeners, connected error handlers and unfinished runs before archiving. Restoring preserves versions without activating triggers.

### Command search

GET `/playground/search` with `scope` (all, workflow, node, run, credential or template) and `term` (up to 80 characters). Scoped searches return up to 25 metadata matches. Combined searches return up to six per resource type. Only latest-version nodes are indexed. Each match includes kind, id, label, hint and optional owner and version. Search excludes archived workflows, configuration, payloads and secrets. Built-in starters and contextual actions are matched in the browser.
