# Architecture decision record

These accepted decisions summarize implemented behavior or explicit project direction through `e0f3215`. Revisit them deliberately. For a change, append a dated entry with the evidence, rejected tradeoff, compatibility impact and migration or rollback path. Keep proposals in the [roadmap](ROADMAP.md).

## D01 · General workflow automation

**Accepted.** DAG nodes, typed configuration, named ports and durable attempts are the core model. Prompt-list CRUD was retired in `2383443`. Future model calls belong in integrations. Keep legacy migrations and fixtures so existing database upgrades remain testable. See the [graph migration](../packages/database/src/migrations/1797438000000-workflow-graph.ts).

## D02 · Workspaces separate product code from runtime infrastructure

**Accepted.** Bun workspaces and Turbo provide one repository with independently built API, worker and web apps. Share domain structures through types, HTTP shapes through contracts, presentation metadata through node definitions and executable handlers through server-only nodes. Keep the engine independent of persistence and frameworks. Tests can compose applications where production code cannot. The tradeoff is explicit registration of dependencies, package boundaries and runtime packaging. See [boundary checks](../scripts/check-boundaries.mjs) and PR #4.

## D03 · PostgreSQL owns definitions and execution truth

**Accepted.** Use TypeORM with explicit migrations instead of schema synchronization. Relational keys enforce version, node and run ownership. JSONB carries varying configuration and results. Published definitions are immutable, with at most one draft and optimistic revision checks under a lock. This preserves history and retry inputs while adding migration and storage costs. API startup runs migrations. Worker startup must leave migration ownership with the API.

## D04 · Separate scheduling, lifecycle and infrastructure

**Accepted.** Graph establishes dependencies, engine schedules handlers, FSM decides legal transitions, orchestrator adds leases and deadlines, database commits records. PostgreSQL uses the `run_status` enum for states. Transition event names are constrained text validated through application logic, not a separate SQL event enum. Initial queue insertion has no transition. Do not repair history by writing status directly. See [transitions migration](../packages/database/src/migrations/1797456000000-run-transitions.ts) and [runtime](../packages/engine/src/core/workflow-runtime.ts).

## D05 · Delivery can repeat

**Accepted.** Redis/BullMQ transports run IDs. PostgreSQL stores the immutable version, lease and checkpoints. Database ownership checks tolerate duplicate jobs and stale workers. Delivery retry, attempt retry, failed-node retry, rerun and lease recovery have different identities and safety policies. See [operation table](ARCHITECTURE.md#state-delivery-and-recovery). Avoid promising exactly-once side effects. A future integration must address idempotency and uncertain completion before automatic replay. In-process mode provides the same durable model without the broker for simpler environments.

## D06 · Separate previews from published execution

**Accepted.** Test runs use a rollback-only transaction and a separate handler allowlist. Published runs persist, even during broker outages. Keep editor previews separate from durable history. The transaction cannot retract network traffic. New external nodes must default to excluded or use a safe stub in preview.

## D07 · Single workspace with environment-specific access

**Accepted.** Trusted loopback development stays open. Production requires caller tokens with optional read-only access. Web Basic authentication forwards the caller's identity using a Bearer token. Never install a shared privileged fallback in the web client. Production reviewer tokens now require membership as described in [Human Approval](HUMAN_APPROVAL.md#who-can-decide). General access still uses shared tokens. A future multi-user design must scope every read, write, credential, execution, background action and telemetry query. See [guard](../apps/api/src/common/guards/access.guard.ts) and [proxy](../apps/web/proxy.ts).

## D08 · Native user diagnostics, internal operations dashboards

**Accepted.** Keep operational collection enabled in both modes. The builder verifies workflow and run access on the server before querying private Loki or Tempo. Return only selected log and span metadata to keep operational dashboards private. Label saved events as a fallback because telemetry collection is asynchronous and retention is limited. Filter individual spans because a propagated trace can cover multiple runs. Derive per-run metrics from persisted timestamps to keep Prometheus labels bounded and preserve timings after telemetry expires.

## D09 · Explicit, restricted expressions

**Accepted for v1.** Use optional `valueMode` on three nodes and default to fixed to preserve older graphs. Only expressions explicitly opted into the restricted grammar are resolved. Stable node IDs survive label edits. The browser offers suggestions and syntax checks. Runtime evaluation uses actual incoming JSON, the execution ID and isolated completed ancestor values. No arbitrary JS, implicit evaluation of data, server globals or secrets. A possible isolate-based engine is exploratory and would need a separate security review and versioned compatibility plan. See [expression guide](../packages/expressions/README.md) and PR #5.

## D10 · Operational scope

**Accepted project direction.** Rootless Podman is the normal local workflow. Keep Compose usable under Docker for CI. Preserve named volumes and back up before database changes. Rebuild on source changes and use access-mode scripts for configuration-only switches. New scaling infrastructure, search engines and broad caching were explicitly deferred. Preserve existing worker reliability features. The [scaling notes](../apps/api/docs/scaling.md) and [node search proposal](../apps/api/docs/node-search.md) are plans.

## D11 · Fresh frontend foundation

Start again in the existing Next.js workspace. Use the shared [UI kit](../packages/ui/README.md) for components and theme tokens. Preserve the production authentication proxy and container health endpoint. Workflow-specific client features and their direct dependencies were removed so future screens can be developed independently of the previous editor.

## D12 · Separate draft testing from published execution

Keep Test available for temporary previews. Enable Run only for a clean published version so edits cannot silently execute an older graph. Use the workflow revision for save and publish, the immutable version ID for execution and the persisted run ID for delivery retries. This keeps the existing worker and queue responsible for durable execution and prevents a delivery retry from creating a second run.

## D13 · Client query state and server HTTP transport

TanStack Query owns browser request state, deduplication, pagination and polling. A QueryClient belongs to one mounted provider so server renders cannot share user data. The NestJS transport uses Axios with the fetch adapter inside Next.js server actions. This keeps fixed routes, per-request authorization, blocked redirects and uncached HTTP reads. Loki and Tempo keep their separate server transport so workflow credentials stay isolated. Writes do not retry automatically because a missing response can follow a successful dispatch.

## D14 · Scope Zustand to the open editor

Each keyed workflow workspace creates its own vanilla Zustand store. This keeps drafts isolated and lets the inspector and canvas update selection, edges and nodes together. Components use selectors for shared state. Local input and panel interactions can stay in React. Keep the existing explicit draft serializer so saving a browser copy excludes UI state and request data.

## Keep canvas annotations on the workflow version · 2026-12-20

Notes and groups share the draft revision and publication boundary. Store them separately from executable nodes and edges so workers never interpret note text or group membership. Group bounds derive from member positions, keeping existing coordinates and graph algorithms intact.

## Suggest references from graph structure · 2026-12-20

The editor derives suggestions from connected ancestors and inserts stable IDs. This works before a first run and avoids copying historical payloads into the draft. Availability still depends on branch execution. Quoted delimiters are handled in the shared parser so validation and worker evaluation agree.

## Keep expression preview data in workspace memory · 2026-12-20

Editing a graph clears execution badges. Preserve the last test and one explicitly selected history snapshot independently so expressions remain editable against known data. Use the current ancestor allowlist and the recorded execution ID. Never run handlers, dispatch jobs or persist trial input on keystrokes. An unavailable branch reports missing data instead of falling back to another run.

## Derive field completions from the selected preview · 2026-12-20

Reuse the preview source and ancestor list so suggestions reflect the same data as evaluation. The expressions package resolves the parent path, inspects own data properties and validates candidate paths. The browser handles caret placement and keyboard interaction. Suggestions contain keys and types without payload values. No schema inference service or persistent field index is required.

## Map recorded fields as references · 2026-12-20

Use the same field iterator for mapping and autocomplete. The mapper pages one level at a time and offers only connected nodes with a recorded single output. A drag transfers an opaque marker. The active editor holds the path and checks the snapshot identity before inserting. This keeps output data out of drag payloads and allows future runs to resolve their own values.

## 2026-12-20 · Workspace credentials

Keep only static identifiers in future credential-aware node configurations. Workflows retain the reference across secret replacements and resolve the current active value at use time. This lets operators rotate a secret without changing published graphs. Replays can therefore use different authentication material. Revocation blocks future lookups, including retries.

The [vault](../packages/credentials/README.md) binds ciphertext to its workspace and revision. The API returns explicit metadata and applies the existing read/write policy. Trusted handlers must derive access from the published node and current lease. No preview path receives plaintext. The resolver cannot prevent a handler from leaking data, so destination and output controls must precede the first external integration.

## HTTP requests require explicit approval · 2026-12-21

The operator approves exact method, endpoint and credential combinations. Workflow authors can map JSON data into the body. They cannot compute a destination, override authentication headers or follow a redirect. This limits where a stored credential can be sent. Approval is checked at publication and execution so that removal also affects existing versions. Only the worker or leased in-process runner resolves a secret.

The default result stores only status. Operators explicitly opt into JSON persistence per endpoint. No temporary preview, failed HTTP node retry or interrupted attempt replay is allowed because the remote action may have succeeded before the worker lost its response. Full reruns are still deliberate new executions and can repeat effects.

## Webhook activation and delivery · 2026-12-21

One stable endpoint per workflow points to an explicitly activated published version. Editing or publishing cannot silently redirect senders to a newer graph. Temporary listeners capture one sample for a saved revision, expire after five minutes and never dispatch work. An inbound credential is a distinct vault kind so webhook senders cannot reuse a platform token or outgoing HTTP key.

The workflow lock serializes activation, version edits and deliveries. A unique event ID and the queued run commit together before dispatch. Concurrent redelivery returns the original run. The first request's selected headers are preserved. Queue publication remains separate and can be retried on duplicate delivery. Manual reruns remain explicit new executions.

## Separate schedule admission from execution · 2026-12-21

A standalone Bun process uses the API image and [trigger service](../packages/triggers/src/schedules.ts). PostgreSQL owns activation and occurrence identity so restarts preserve deadlines. A single transaction records the run and next time. Pending dispatch is retried by run ID. One overdue occurrence is admitted per schedule after downtime to bound repeated external actions. Manual and webhook workflows retain their existing execution paths. See [rollback](database/README.md).

## Use stable output identifiers for editable routes · 2026-12-21

[Switch](SWITCH.md) resolves output descriptors from the node's config. Labels and indices change during normal editing, so edges and attempts use stable IDs. The existing string settings and source port columns support this without a migration. Published Condition graphs retain `yes` and `no`. History reads labels from the executed version. An all-match Switch emits on each matching ID and the existing engine resolves inactive paths. Before rolling back to an older worker, drain runs using the new kind and prevent new submissions of those versions.

## Keep collections explicit on existing ports · 2026-12-21

[Split Out](../packages/items/README.md) emits a single collection with original indexes and a count. An active empty collection differs from a skipped port. This preserves the engine's node-level checkpoints and avoids multiplying external calls or changing existing array-valued fields. Per-item execution needs a separate retry and side-effect design. Before rollback, stop submissions and drain versions containing Split Out.

## Share comparisons and scope item references to Filter · 2026-12-21

[Filter](../packages/conditions/README.md) compiles one predicate per execution. It reuses the restricted expression path parser for item references and keeps existing expression roots unchanged elsewhere. Condition retains its numeric input errors and Switch retains fallback behavior. Filter emits one collection, including when empty, so no additional external calls occur. History derives counts from existing attempts. Drain runs using Filter before reverting to earlier workers.

## Separate source identity from collection order · 2026-12-21

[Sort](../packages/items/README.md#sort-contract) changes array positions while keeping original item indexes. Collection validation now enforces unique, bounded indexes in any order so a downstream Filter can consume sorted output. Stable ties preserve earlier ordering decisions. Text uses locale-independent comparison and dates use the shared parser for browser and worker consistency. Reverting requires draining runs using Sort and preventing submissions of affected versions because older workers require increasing indexes.

## Limit follows the current collection order · 2026-12-21

[Limit](../packages/items/README.md#try-limit) slices the current sequence, preserving source identity and relative order even when taking the last items. Zero emits an active empty collection so downstream behavior stays consistent with Filter. History derives counts from persisted attempts. No migration is needed. Drain runs using Limit before reverting to an earlier worker.

## Compare duplicates within one collection · 2026-12-21

[Remove Duplicates](../packages/items/README.md#try-remove-duplicates) compares JSON values with recursive object key ordering so PostgreSQL JSONB round trips cannot alter equality. Missing comparison fields retain incomplete records individually. Explicit null values participate in equality. First and last use incoming order so an upstream Sort can control priority. No cross-run state, migration or external effect is required. Drain affected versions before rolling back workers.

## Aggregate creates new summary items · 2026-12-21

A summary can represent many rows, so [Aggregate](../packages/items/README.md#aggregate-contract) starts new indexes in first-seen group order. This preserves the collection contract for Sort, Filter and Limit. An ungrouped empty input yields a single summary to expose zero counts. Grouped empty input has no keys and emits an empty collection. History reports input and output counts independently of exclusion counts. No schema change is needed. Drain versions containing Aggregate before reverting to older workers.

## Loop checkpoints belong to the run · 2026-12-21

[Loop Over Items](LOOP_OVER_ITEMS.md) keeps ordered, deterministic steps inside one node to preserve DAG scheduling and safe replay. A run can change worker and attempt while keeping completed batches. Keying checkpoints by run, node and batch prevents duplicate pages across attempts. Storing the producing attempt separately preserves provenance. New runs have independent checkpoints. External operations need a separate recovery and idempotency design.

## Append Collections preserves all active rows · 2026-12-21

The existing Merge handler overwrites matching object keys, including collection envelopes. A separate [Append Collections](../packages/items/README.md#append-contract) node preserves published Merge behavior. Persistence can reorder wires, so Append orders branches by stable source ID and exposes both directions. Different branches can reuse the same index. Consecutive output indexes keep downstream collection references unambiguous. No migration is required.

## Named inputs and Join · 2026-12-21

[Named inputs](../packages/node-definitions/readme.md#input-ports) give the two sides of a Join stable identities across edits, publication and recovery. Existing edges default to `in`. PostgreSQL already keys edges by both port IDs and the engine already routes target ports. No schema or published graph rewrite is needed. Keep both Join inputs required for publication and treat skipped branches as empty at execution. The [hash join](JOIN.md) counts matches by group size and limits emitted rows to bound duplicate expansion.

## Deterministic field transformations · 2026-12-21

Text and Date & Time explicitly select one object or a collection to avoid mistaking business objects containing `count` and `items` for collection envelopes. UTC and explicit source dates make results reproducible on workers and in browsers. Group By keeps original records in arrays so Flatten can expand them later. Wait requires independent persistence and scheduling work.

## 2026-12-21 · Suspend the run at a durable Wait

The existing sequential scheduler makes a whole-run pause safe between attempts. PostgreSQL owns the deadline so a lost queue message or restarted process cannot erase it. The worker rechecks eligibility under lock and restores committed outputs on the same version. A normal wake consumes no crash recovery budget. The [Wait guide](WAIT.md) explains lease loss, preview behavior and timing limits.

## 2026-12-21 · Retry before routing errors

A retry delay uses the durable waiting state so the worker can release its slot. Only explicitly eligible local operations opt into automatic retries. An external request may already have produced a side effect. Handled errors produce a sanitized, reusable output checkpoint. Only an intentional Stop and Error can expose a matching author-configured message. This keeps arbitrary handler exceptions out of execution history. See [the policy contract](../packages/errors/README.md).

## 2026-12-21 · Pin one error handler per source

Failure and handler admission share a transaction to remove the gap between recording failure and dispatch. The scheduler can recover queued handler runs using their unique source reference. The failure payload omits raw data and free-form messages. Error Trigger versions never recursively raise handler runs. See [Error Trigger](ERROR_TRIGGER.md).

## 2026-12-21 · Return committed responses at authenticated ingress

Keep socket ownership in the API. The response node computes a JSON result, which the normal attempt checkpoint persists. Only the authenticated live caller can receive that result through webhook delivery. A bounded wait outside the admission transaction avoids holding database locks while workers run. Existing graphs retain immediate acknowledgement. See [response limits](WEBHOOK_TRIGGER.md#respond-to-webhook).

## 2026-12-22 · Keep preview fixtures local and reuse the draft write path

Pins live in editor memory and clear on reload. They never replace production inputs or enter a published graph. Isolated tests send the selected fixture to the preview endpoint only on request. Version history adds read routes. Restoration uses the existing revision-checked draft save, preserving the current name and keeping published versions immutable. Replacing an unpublished draft requires explicit confirmation because it has no independent undo history. No database changes are required.

## 2026-12-22 · Separate workspace preferences, recovery and execution records

Folders, tags, favorites and recently opened IDs are browser-local preferences. Opt-in tab recovery stores draft graph edits keyed by source or workflow revision in session storage. It excludes execution records and preview pins. This avoids writing incomplete edits to shared drafts. Users must still explicitly save. A rename updates workflow metadata under a revision lock and leaves published graphs unchanged. Duplication uses draft creation and carries the graph's existing credential references within the workspace.

Execution playback reads stored attempts and the historical version. It never dispatches a handler. The timeline orders attempt starts and is independent of worker scheduling. The feed only requests summary fields. Run payloads load when the inspector opens.

## 2026-12-22 · Debug holds

POST /playground/versions/:id/debug accepts a unique breakpoints array of 1–40 published node keys excluding Wait. These are real runs with normal side effects. The worker stores the run's remaining keys in workflow_runs.breakpoints, releases the lease via suspend before opening an attempt and uses a reserved year-9999 deadline to keep the existing scheduler and wait constraints. Clients should display wait.breakpoint instead of that date. POST /playground/runs/:id/continue with nodeKey atomically consumes that key and makes the wait due. Stale or repeated requests and timer waits return 409. The scheduler delivers and the worker restores completed attempts through the normal FSM. Cancel or drain debug runs before migration rollback. Deploy the migration and updated workers before enabling debug requests.

Pinned data stays in editor memory. Preview can start after a pinned default output on a single-input path. This substitutes a temporary manual trigger and retains the preview handler allowlist. Pins never alter real worker runs.

## 2026-12-23 · Execution debugger and workspace

- Persist the step request with the run so a worker change or a suspended operation cannot lose the user's intent. Reuse the existing hold and release transaction. Watch expressions use recorded data and do not run nodes.
- Keep credential checks explicit. A real GET can cause external effects and creates a published workflow and run. Reuse the worker and configured target restrictions. A rotation reminder cannot establish actual provider expiry.
- Share portable templates within the workspace. Strip credential bindings and workflow-specific error references, and require replacement bindings. Literal fields still require review.
- Keep UI preferences in this browser. The history window filters the view. It grants no permission to delete execution data.

## 2026-12-23 · Inspection, conditional suspension and notifications

- Keep node form metadata in the public node definitions. Use a shared web renderer for common properties and retain dedicated editors for complex collections. Runtime validation remains authoritative.
- Store test fixtures and pins in editor memory. Loading and editing data never changes a published graph. Worker runs use real inputs and credentials. Named views, bookmarks and collapsed groups stay local to the canvas.
- Evaluate debug conditions at scheduling time. Hold only unhandled failures after retries. A distinct failure acknowledgement protects a hold from an earlier Continue request for the same node. Apply the database migration before updating the worker, API and web together.
- Build the inbox from stored run history and current dependency and credential metadata. The original inbox kept 1,000 browser-local read identifiers. Phase 61 replaces those marks with workspace receipts.
- Keep the 40-node contract. Larger synthetic graphs measure React Flow rendering separately from API validation and worker execution.

## 2026-12-26 · Frontend ownership

Keep URL handling in Next.js and feature state close to its screen. This lets the builder evolve while preserving links to saved workflows and executions. Shared inspection and expression editing take caller-supplied data so they can be reused without depending on the builder store or authenticated HTTP client. Keep graph-specific node forms in the builder. [Import checks](../scripts/web-boundaries.mjs) guard these boundaries alongside workspace rules.

## 2026-12-26 · Shared visual roles

Keep the existing light, dark and system preference values so saved choices continue to work. Use semantic colors from @workflow/ui and reserve the primary accent for interactive selection and actions. Execution status retains text alongside color. The UI package owns presentation and accessible controls. Data fetching, cursor interpretation, filtering and saved preferences stay in web features.

## 2026-12-26 · Lexisync appearance

Use the public GraphQL client as the visual reference for both themes. Deliver Fira Code through Fontsource to keep page rendering independent of external font services. Keep workflow state colors separate from syntax tokens, with darker light-mode expression colors and stronger field outlines for contrast. Preserve the existing theme preference keys.

## 2026-12-26 · Authoring controls and canvas

- Separate neutral node identity from semantic run and port color. Keep one geometry catalog for rendering and layout so first render, paste and undo agree on sizes.
- Restrict bypass to a single validated preview of a transformation. Worker execution always uses the published graph. This avoids silently changing a published automation or its external effects.
- Keep serializable presentation metadata in node definitions, shared controls in UI and rendering in node forms. Web supplies graph-aware and credential controls via slots. Hidden field values survive changes in visibility. The existing server validators remain authoritative.

## 2026-12-27 · Builder interactions

- Store an acknowledged baseline separately from undo history so a slow autosave does not mark newer parameters as saved.
- Validate both ends of connections with the shared contract. Use actual recorded output shapes on the canvas. Avoid inferring a schema when there is no output for a port.
- Model group hierarchy through strict membership containment. This preserves flat drafts without introducing parent IDs or cycle repair. Persist extra frame space in the existing annotations JSONB. Group collapse and density stay outside workflow execution.
- Replacing an operation starts with its catalog defaults. Keep only compatible edges, preserve their order, and present the loss count before committing one undoable edit.

## 2026-12-27 · Data mapping and expression authoring

- Keep typed projections as a versioned JSON plan in a separate value mode. The string-valued configuration remains compatible with older fixed values and expression templates. Only nodes accepting objects or JSON bodies opt in. Use the same browser-safe package for preview, validation and execution.
- Use single restricted source paths and bounded transforms. An optional default handles absence and null. Invalid types, disallowed ancestors and malformed references still fail. Collection predicate syntax remains separate.
- Store only built-in snippet identifiers as favorites. Keep comparison samples in the expanded dialog. Neither sampled values nor run outputs become literal graph fields through auto-mapping.

## Editor replay and library previews · 2026-12-27

Replay is a local visualization of recorded attempts. It never starts a run, advances a paused worker or changes the draft. Only a matching graph can display replay frames. Preview data, pinning and worker execution remain separate.

The workflow grid requests a single batch for the visible page. The API filters by workspace and archive state before projecting node positions, kinds and edge endpoints. This avoids loading complete workflow definitions for a list and keeps configurations and run data out of thumbnail responses. The list remains usable if preview loading fails.

## Execution filters and analytics comparisons · 2026-12-28

The workspace feed orders and filters before pagination in PostgreSQL. Each sort uses the run UUID to break ties. The trigger comes from the executed version so an edited draft cannot reclassify historical runs. The feed excludes attempt payloads, which are loaded on inspection.

Analytics and its execution links use UTC queue dates with an exclusive next midnight. This keeps drill-down membership independent of the local date picker and display time zone. Outcome rates include all queued runs. Duration links use the finished filter to match the aggregate. The previous window covers the same number of UTC calendar days immediately before the current one. A range including today can contain a partial day. Comparisons reuse the aggregate endpoint and never estimate a period mean from unweighted daily averages.

## Execution and dependency views · 2026-12-28

Execution links carry filter values and run identifiers. Saved views and column choices stay in the browser. Bulk operations submit each confirmed run to its existing endpoint to preserve per-run eligibility and transition checks. This means partial results are possible and closing the page can interrupt a batch.

Analytics uses finished attempts scoped to the UTC queue dates of their runs. Deduplicate run IDs when drilling into retries or failures. Dependency impact covers the latest and active versions. Credential usage covers all versions of non-archived workflows. Preserve the distinction when reviewing revocation and route historical links to snapshots.

## Workspace productivity · 2026-12-29

Read and dismissal state belongs to the single workspace. The inbox derives events from existing run and resource metadata so resumed breakpoints and resolved dependencies disappear. Only receipts persist. A second user identity model would require per-user keys and an explicit migration. Browser-only read marks from Phase 35 are left untouched.

Workflow folder paths are slash-separated organization metadata. A folder appears when a workflow uses its path. Organization revisions protect against stale tag and folder updates. The batch endpoint locks workflows in stable order and rolls back the whole request on conflicts. Archive increments the workflow revision, rejects active triggers and unfinished runs and preserves all versions. Starting a run and reopening a past run for retry or rerun check workflow availability under lock.

Search reads only metadata through GET so the production read token can use it. The command palette saves selected labels or short run IDs, never the freeform query. Preferences, named library views, template favorites and recents remain browser-local. Export includes only recognized preferences and theme. Clearing local activity never discards recovery drafts, run records or credentials.

## Public marketing routes · 2026-12-29

Keep the workflow library at `/` to preserve existing workspace links. The [web proxy](../apps/web/proxy.ts) permits anonymous GET and HEAD requests for the [listed public pages](../apps/web/lib/public-site.ts), their share images, robots file and sitemap. Enumerating each path prevents a future private route under `/orcause` from becoming public by accident. Keep server actions and unlisted paths behind the production guard. [Guard tests](../apps/web/tests/marketing.test.mjs) cover both access modes for event logging.

Use the built-in order fulfillment workflow as the public example. A small SVG summary keeps the branches readable on phones. Load the full graph only for visitors who open the inspector. The simulation uses fixed rules and synthetic inputs so it requires no worker access. Opening the builder starts an unsaved copy with the original defaults. This keeps visitor edits out of URLs, drafts and run history.

Generate canonical links, the sitemap and per-page social images at build time so they use the configured public origin even behind a reverse proxy. Include the origin and analytics flag in the Turbo build cache key. Keep [conversion logging](MARKETING.md#measure-engagement) off by default for self-hosted installations. Opting in permits a single POST route for fixed event and page names. Anonymous counts support measuring demo completion and interest in the builder without storing visitor identifiers or sample content.

## Durable child calls · 2026-12-29

[Execute Sub-workflow](SUB_WORKFLOWS.md) pins the child's published version UUID. This preserves the behavior of an existing caller when the child is edited. Validate the expanded call tree at publication and check availability and actual ancestry on admission. Bound expansion to four levels and 32 call sites to contain branching even when no individual path is long.

Create a child and suspend its parent atomically so a single worker can execute both. Uniqueness on the parent run and call node lets recovery consume an existing child result safely. Do not retry the call automatically because the child may have performed external operations. Let the parent's node policy handle child failures first. Only a terminal root failure can dispatch an Error Trigger, avoiding duplicate handlers and recursion through nested calls.

## One-time webhook callbacks · 2026-12-30

[Wait for Webhook](WAIT_FOR_WEBHOOK.md) registers a separate address for each reached node and run. A skipped branch therefore has no address, and a late sender cannot fulfill a later wait. The UUID identifies the checkpoint. Authentication uses an active webhook credential so access can be rotated or revoked without republishing a workflow.

Store the original deadline, receipt time and JSON object under the same run lock used for cancellation and claims. Use the database clock to reject expired callbacks even when dispatch is delayed. Moving the existing wakeup time on acceptance lets the scheduler recover missed deliveries without a new process or an HTTP handler taking ownership of a run. A replacement worker can safely consume the persisted outcome after lease loss.

## Reviewer identity and durable decisions · 2026-12-30

[Human Approval](HUMAN_APPROVAL.md) requires a distinct production reviewer token mapped to a user with current owner or editor membership. Shared credentials cannot identify a reviewer. The guard checks membership on access and the decision transaction locks it again to serialize with revocation. A reviewer can read this single workspace and decide any pending request. Local mode keeps the shared `local` actor for private development. Per-node assignments and user sessions remain future work.

Store the actor as a snapshot so removing membership preserves the decision record. The API accepts one answer under the run lock before the database deadline and advances the existing wakeup. Only a leased worker resumes execution. A timeout has its own branch and never attributes rejection to a person. Rollback refuses to remove the table while definitions or reviews exist.

## Explicit JavaScript jobs · 2026-12-30

[Code](CODE_NODE.md) is a separate transformation with a versioned data-only protocol. Browser expressions retain their existing parser and semantics. Evaluating source in the worker would give a blocking script the same process as lease renewal and credential handling. Instead a dedicated runner starts one disposable process per job, with a bounded QuickJS WebAssembly context and a parent-enforced deadline. Compose removes external networking and supplies a private Unix socket. Use the same protocol for explicit tests and published runs.

The worker checks ownership while awaiting long jobs. Cancelling in PostgreSQL alone prevented late writes but originally left the child running until timeout. The browser regression now checks the worker cancellation event as well as durable state. The worker keeps normal transactional ownership checks. Guest results may be nondeterministic, so a crashed attempt requires manual review. Committed upstream values can still be reused. No migration is needed. Keep matching executors deployed while published graphs use Code. Removing runner access makes these steps fail with a fixed diagnostic.

## Reviewed integration modules · 2026-12-30

The [integration SDK](INTEGRATION_SDK.md) keeps browser metadata and executable adapters in different packages. Integrations run as trusted, compiled worker code. Registration is explicit so a generated scaffold cannot enable a new credential path, preview, retry or lease replay. The Code node retains its isolated runner.

Store the optional definition pin in the existing string config. This preserves the wire format, copies pins through graph operations and avoids rewriting immutable published rows. Resolve missing pins to v1 regardless of future releases. Keep the pin outside editable defaults so the form and catalog agree.

Bind one approved HTTP operation to the current attempt. The transport injects authorization after lease and credential checks so integrations never need plaintext key access. The optional rate limit is process-local. A provider-wide quota across workers would require coordination beyond the current single-workspace deployment.

## Slack delivery · 2026-12-30

Keep [Slack](SLACK.md) transport server-only and separate from user-defined HTTP targets. The node receives a single-use capability bound to its published lease. Connection checks and channel discovery accept a credential ID and return only selected metadata. Reads may retry a short rate limit once. An ambiguous send can already have reached Slack, so the worker never retries it automatically. Local cooldowns do not guarantee a shared quota.

## GitHub v1 · 2026-12-30

Use a single [GitHub node](GITHUB.md) with a versioned operation selector and fixed API routes. Reuse the SDK and scoped lease resolver. Browser discovery returns only metadata. GitHub response payloads can contain patches and personal information, so each operation projects selected fields. Keep paginated reads explicit to bound worker time. Never follow provider pagination URLs or retry uncertain writes. Cooldowns remain process-local pending coordinated quotas.

## Provider OAuth · 2026-12-30

Keep provider authorization separate from workspace authentication. Reuse existing credential kinds so published nodes and manual tokens remain valid. Bind state to the browser and persist a short-lived digest so multiple API processes can reject callback replay. Serialize refresh with the credential row lock to protect rotating tokens. Recheck worker ownership after waiting. Preserve references only for the same provider subject. Disconnect locally to avoid silently revoking a shared installation. See [OAuth](OAUTH.md).

## Quota admission before external attempts · 2026-12-31

Keep rate windows in the existing Redis instance and durable waits in PostgreSQL. A worker obtains a reservation after debugger holds and revalidates its lease before it can start an attempt. If Redis admission fails, schedule another check in 15 seconds. A future cooldown write cannot change a provider response. This separates safe pre-dispatch waits from ambiguous write outcomes. OAuth connections use the verified subject, manual connections use the credential ID. See [rate limits](RATE_LIMITS.md).

## Event identity outlives a subscription · 2026-12-31

Bind the signature to the subscription ID so rotating the endpoint invalidates old signatures. Deduplicate by the stable trigger, provider and event ID so reactivation cannot replay an admitted event into another version. Commit each event and its run together in PostgreSQL. Polling commits the cursor in the same transaction after checking lease ownership and version. Queue dispatch can repeat, so worker leases remain authoritative. See [integration triggers](INTEGRATION_TRIGGERS.md).

## Durable GitHub hook management · 2026-12-31

Keep remote writes outside publication and activation transactions. The scheduler claims a separate job that survives subscription deletion. Verify callback ownership before cleanup. Reuse credential encryption with a distinct hook binding and one random key per subscription. The scheduler now requires access to the GitHub credential keyring.

## Slack installation scope · 2026-12-31

Use one signed endpoint per deployment. Bind subscriptions to the configured app and team so changing installation cannot silently reassign workflows. Keep provider app setup separate from outbound OAuth grants. Defer queue publication to the scheduler to avoid waiting for Redis in the callback.

## Credential-aware polling · 2026-12-31

Keep issue polling as a GitHub Trigger event. Use credential references from the pinned graph and recheck revision under a shared lock at admission. A digest of the normalized issue snapshot distinguishes edits within one second. Polling cannot reconstruct all intermediate changes. Use webhooks for individual actions.

## Google OAuth · 2026-12-31

Use an OAuth-only credential kind and bind reconnect to the stable Google subject. Keep the first grant limited to identity and email so users can connect without granting mail or file access. Request service-specific permissions separately when corresponding nodes ship.

## Google service permissions · 2026-12-31

Scope lists distinguish service connections while retaining the existing encrypted Google credential kind. Bind scopes to OAuth state and reconnect, validate them at publish and on the worker, and issue no automatic retries for ambiguous writes. Gmail uses a fixed recipient and subject to keep external delivery destinations explicit.

## Sheets value handling · 2026-12-31

Use bounded A1 ranges and a fixed tab name to constrain data size. The Sheets grant permits both reads and writes. Treat input strings as literal values through RAW so user data cannot turn into formulas. Keep external reads out of previews to protect private rows.

## Explicit Google service selection · 2026-12-31

Phase 22 supersedes the separate-service recommendation. Request the explicit union of existing and selected services on reconnect. Avoid automatically combining project-wide grants because [Google incremental authorization](https://developers.google.com/identity/protocols/oauth2/web-server#incrementalAuth) can include permissions granted through other clients. Reject partial and unexpected scopes. Keep the encrypted grant and existing OAuth JSONB scopes array. No schema migration or automatic consolidation is required. Before rolling back to a single-service worker, replace shared references with individually authorized connections and account for published versions still in use.

## 2026-12-31 · External PostgreSQL actions

Keep connection destinations and write and SQL permissions in [server profiles](POSTGRES.md). Store only the encrypted target reference and password in the credential vault. Resolve credentials at execution under a worker lease. Use bound parameters and transaction-scoped operations. Custom SELECT uses a bounded cursor and discards the session because functions can alter session settings. The external commit and platform checkpoint cannot be atomic, so automatic retry, replay and live draft execution stay disabled.

## 2027-01-01 · PostgreSQL polling

Use the existing scheduler and transactional integration event store to avoid extra processes and replication privileges. Use an integer primary key and optional non-null timestamptz, preserving microseconds during comparison. Bind progress to the external source without including passwords so password rotation preserves progress. Polling observes visible row states. Use a change log or CDC if deletes, intermediate states or out-of-order commits must be captured.

## 2027-01-01 · External database adapters and MySQL

External pools and result normalization live in `@workflow/database-adapters` to keep customer targets independent of platform TypeORM. Shared browser-safe compilation binds values in the selected dialect. The leased worker injects a database capability matching one credential. MySQL structured writes require InnoDB because the row limit can be checked only after a statement executes. Custom SQL uses an independent permission and disposable read-only sessions. Database grants remain the access boundary. Local fixtures pin their authentication key because accepting an unverified key could expose a credential.

## 2027-01-01 · MySQL polling

Use read-only table polling to reuse the existing scheduler and durable admission transaction without binlog privileges. Retain the PostgreSQL cursor format and separate MySQL origins by provider. Compare integer keys using exact decimal casts and format timestamps with six fractional digits in UTC so paging cannot round away key or time differences. Require a stable primary key and a timestamp maintained by the source for changes. This design intentionally omits deletes and intermediate versions.

## MongoDB action scope · 2027-01-01

Use an operator-approved direct host and database per credential. Topology discovery could move connections outside the approved target. The browser-safe compiler permits a small document and aggregation grammar to keep dynamic input inside the same policy as static JSON. The worker owns BSON encoding and driver calls. Bulk writes recheck the filter against bounded IDs and can partially succeed on standalone servers. Automatic retry could duplicate an external change. Retire dependent workflows and migrate credential records before reverting migration 1797750000000. Even revoked rows block downgrade. See [MongoDB actions](MONGODB.md).

## 2027-01-01 · Resume MongoDB streams under scheduler leases

Reuse scheduler leases and the integration event transaction so a crash cannot advance a checkpoint past an uncommitted batch. Bounded reads allow other subscriptions to run and release cursors on shutdown. Bind resume tokens to the source and filter. Derive event identity from the physical namespace and change token because document lookups can differ on redelivery. Pause on invalid checkpoints or lost history to make a potential gap visible to operators. This trades continuous listening for scheduler latency and requires adequate oplog retention. See [recovery steps](MONGODB_TRIGGER.md#activation-and-recovery).

## 2027-01-01 · Redis actions

Require dedicated targets and prefixes. Grant writes, scan and publish separately. Disable transparent command replay so a lost response cannot cause an automatic second mutation.

## 2027-01-01 · Redis Trigger

Keep Streams durable with inclusive anchor checks. Limit Pub/Sub to best-effort single-scheduler delivery with a bounded expiring buffer.

## 2027-01-01 · RabbitMQ actions

Separate connector access from HTTP and database capabilities. Require an active worker lease and stable message identity.

## 2027-01-01 · RabbitMQ Trigger

An unsettled delivery remains on its own connection until PostgreSQL confirms admission. Lost replies can redeliver safely with stable producer IDs.

## 2027-01-01 · Kafka actions

Require exact topic grants and disable implicit producer retries to keep ambiguous writes visible.

## 2027-01-01 · Kafka Trigger

Use the admission transaction for offsets to avoid acknowledging uncommitted runs.

## 2027-01-01 · Amazon S3 actions

Require an explicit prefix and limit payload size to keep object contents within workflow history budgets.

## 2027-01-01 · S3 Trigger

Use direct notifications to capture deletions and rapid updates without scanning buckets.

## 2027-01-01 · Discord actions

Bound and sanitize provider responses centrally because error bodies and transport exceptions can contain private data.

## 2027-01-01 · Telegram actions

Keep complete bot tokens in the credential vault and discard transport errors containing authenticated URLs.

## 2027-01-02 · Telegram Trigger

Serialize activation by bot identity because aliases share one Telegram update queue. Send only committed offsets to Telegram.

## 2027-01-02 · Notion actions

Scope Notion to explicit page IDs and project only useful page and block fields to avoid exposing unrelated properties or temporary attachment links.

## 2027-01-02 · Authorize workflow actions against a shared grant policy

Use the same provider and action definitions at SDK registration, publication and execution to prevent permission checks from diverging. Only explicit consent can add access. During refresh, require equivalent grants to avoid silently expanding privileges or breaking published nodes. Keep disconnect local because a remote installation may serve other workflows. Health checks verify identity on demand and return a timestamped result without persisting provider responses.

## 2027-01-02 · Keep Notion OAuth inside the approved connector

Bind consent to the workspace and bot IDs because display names can change. Preserve the manual credential kind and driver so existing published graphs retain their page restrictions. Use one configured target for OAuth rather than letting a workflow choose a profile at execution time. The existing grant scope array authenticates the local target without a new column. Rollback refuses pending grants and stored OAuth records.

## Provider boundaries and checkpoint size · 2027-01-02

Notion delivery authentication uses a separate operator-managed subscription token. A Notion OAuth account cannot sign webhook events. Shared event admission retains the retry identity and excludes changing delivery metadata. Google polling reuses the scheduler and durable subscription transactions to avoid holding database locks during network calls. New Google permissions are opt-in to preserve existing grants.

Sheets records a bounded positional snapshot to fit the existing 2,048-character cursor. Sorting can look like edits. Small file envelopes stay within existing JSON budgets at the cost of retaining contents in history. Larger files need a storage and retention design. Disable new subscriptions before rollback and remove Microsoft grants and pending consent attempts before reverting their database constraint.
