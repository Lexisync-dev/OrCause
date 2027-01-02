# Session handoff

**Snapshot taken 2027-01-02.** Local development through Phase 50 on `workflow-google-sheets-trigger`. Last verified code revision `f5ae230`. The stack begins at main `b9047d9`. No deployment, external authorization, push or PR. Preserve unrelated edits in docs/MONGODB.md, future.md, database options, skill directories and the sample-message scaffold.

## Resume in five minutes

1. Read [AGENTS.md](../AGENTS.md) and [project context](PROJECT_CONTEXT.md). Run the read-only checks below. Compare HEAD with this snapshot. If the branch or files have changed, use current user intent and source first.
2. Read [progress and defects](PROGRESS.md), [decisions](DECISIONS.md), [system contracts](ARCHITECTURE.md) and [roadmap](ROADMAP.md). Existing in-depth guides live under [architecture](architecture/README.md), [development](development/README.md), [database](database/README.md) and [execution engine](execution-engine/README.md).
3. Read the [SDK guide](INTEGRATION_SDK.md), [catalog](../packages/node-definitions/src/core/registry.ts), [bindings](../packages/nodes/src/registry.ts), [transport](../packages/nodes/src/integrations/http-client.ts) and [worker test](../apps/web/e2e/integration-sdk.spec.ts).

```sh
git status -sb
git log -5 --oneline --decorate
git diff --stat
git diff --cached --stat
git log --oneline 756b513..HEAD
```

## Exact stopping point

The eight branches are cumulative. Use the tip for combined tests. In order they are workflow-notion-trigger, workflow-microsoft-oauth, workflow-google-oauth-scopes, workflow-binary, workflow-google-drive, workflow-google-drive-trigger, workflow-gmail-trigger and workflow-google-sheets-trigger. The last branch includes the callback relay allowlist, scheduler refresh configuration, icon and template fixes and browser tests for earlier phases.

Read [Notion setup](NOTION_TRIGGER.md), [Microsoft](MICROSOFT_OAUTH.md) and [Google actions and triggers](GOOGLE_ACTIONS.md). Use a dedicated HTTPS POST route for Notion events. Keep webhook deliveries off the OAuth relay. Microsoft requires an updated relay and tunnel configuration if using local HTTPS callbacks. No external service settings were changed.

Verification on this stack used a production web build, all 36 Turbo typechecks (10 cached), workspace boundaries, 162 package tests, 275 web tests, three relay tests and ten Chromium cases across integration-expansion, oauth and slack-trigger. Disposable PostgreSQL suites covered migrations, webhooks, Google actions and polls, and Microsoft grants (27 cases). The Google poll suite passed again with short-lived tokens. Provider responses were synthetic. The scheduler and leased execution paths ran in tests, without a persistent queue deployment or live third-party writes.

## Previous Notion OAuth checkpoint

Phase 42 [Notion OAuth](OAUTH.md#notion-account-setup) verified with live consent and a successful read-only Get page worker run after sharing the page. The [callback relay](OAUTH.md#provider-specific-callbacks-for-local-development) passed public HTTPS checks and blocked workspace routes. The original Phase 42 checks covered the production build, boundaries, 416 unit tests, 21 isolated PostgreSQL tests and eight Chromium tests. Three unrelated broker tests skipped. After callback changes, 21 focused OAuth and relay tests passed and Podman was rebuilt. Live Slack consent remains unverified. Next review hosted CI and plan the Notion Trigger.

## Previous MongoDB actions checkpoint

Phase 27.1–27.10 implemented [MongoDB actions](MONGODB.md) and migration 1797750000000. Local commits only. The existing stack was left running unchanged. Next configure matching API and worker target profiles in staging and test the MongoDB order lookup template with a read-only TLS login. Confirm your collection grants before enabling mutations. A MongoDB trigger remains proposed.

Verification included 35 workspace type checks, boundaries, Compose config, API, worker and production web builds, 373 scoped tests, and eight migration and MongoDB tests with 354 assertions using disposable MongoDB 8 and PostgreSQL 17. MongoDB ran through the leased worker processor in process. Chrome covered template setup and JSON validation plus two MySQL regressions. A separate queue-backed MongoDB execution, production TLS and hosted CI are unverified. Repository-wide lint sees unrelated local skill, demo, browser artifact and sample files. Check tracked files separately.

## Previous MySQL Trigger checkpoint

Phase 26.1–26.10 implemented [MySQL Trigger](MYSQL_TRIGGER.md). No new platform migration. Local commits only. The running workspace remains on Phase 25. Before testing locally after deployment, include the scheduler in any MySQL target override. The existing demo override covers API and worker only. Try Watch MySQL orders in new rows mode with Include existing rows on a small synthetic table. Deactivate after testing.

Verified 35 workspace type checks (10 cached), boundaries, Compose config, production web build, 367 scoped tests, seven PostgreSQL regression and migration tests and 236 assertions against isolated MySQL 8.4 and PostgreSQL 17 databases. Four Chrome tests covered MySQL and PostgreSQL actions and polling with a separate scheduler, Redis and worker. Hosted CI and staging TLS remain unverified. Polling misses deletes, intermediate states and commits below the watermark.

## Previous MySQL actions checkpoint

Phase 25.1–25.10 implemented [MySQL actions](MYSQL.md) and extracted the server-only database adapter workspace. Local commits only. The shared running stack was left in place. Next configure matching approved profiles on API and worker in staging, apply migration 1797740000000, and verify a TLS-backed read with the MySQL order lookup template. MySQL polling remains proposed.

Verified frozen installation, boundaries, 35 workspace type checks (20 cached), 362 scoped tests, the production web build, three isolated Chrome tests, seven PostgreSQL and migration tests and the isolated MySQL 8.4 API and leased processor test (172 assertions). MySQL tests used local transport with a pinned public key and in-process worker processing. Production TLS, a separate queue-backed MySQL worker and hosted CI remain unverified.

## Previous PostgreSQL Trigger checkpoint

Phase 24.1–24.10 implemented [PostgreSQL Trigger](POSTGRES_TRIGGER.md). No platform migration. Local commits only. The running workspace still uses the previous release. Next, when deploying, configure matching approved targets and vault keys on scheduler, API and worker. The existing local demo override may only list API and worker. Include the scheduler before testing polling. Use the Watch PostgreSQL orders template and opt into existing rows only on disposable data.

Verified 34 workspace type checks (30 cached on final pass), boundaries, Compose config, production Webpack build, 357 unit tests across web, triggers, credentials, nodes and API, six PostgreSQL migration and integration tests with 336 assertions, and five isolated Chrome tests with API, Redis, scheduler and worker. The browser test found and verified a fix for a template gallery assumption that every starter used manual JSON. External staging TLS and full hosted CI are unverified. Polling misses deletes, intermediate updates and late commits below the cursor.

## Previous PostgreSQL actions checkpoint

Phase 23.1–23.10 implemented [PostgreSQL actions](POSTGRES.md). No push or running stack change. Next, configure an approved staging target on API and worker, deploy with the web app, test TLS and try the PostgreSQL order lookup template. Keep writes and custom SQL disabled unless needed. No PostgreSQL trigger yet.

Passed all 34 type checks (9 cached), workspace boundaries, 340 unit tests across SDK, credentials, nodes and web, six isolated integration and migration tests, the production Webpack build and five Chrome scenarios. The database fixture used two local PostgreSQL 17 clusters with TLS disabled and invoked the worker processor in the test process. No live external database was used. Full hosted CI is pending. PR #53's execution filter assertion assumed no earlier webhook runs. The scoped test at `d082407` passed alongside the webhook scenario. Local repository-wide lint also sees unrelated untracked and generated files.

## Previous unified Google checkpoint

Phase 22 added [combined Google permissions](GOOGLE_ACTIONS.md) and additive reconnects for existing credentials. No migration. Branch local, running workspace unchanged. Next, deploy web, API and worker together when requested. In Credentials, select both services and complete consent with an approved test account. Verify both nodes, token renewal and reconnect with disposable data. Test connection alone only checks identity.

Passed 34 workspace type checks (25 cached), boundaries, 266 web tests, 12 OAuth tests, five credentials tests, two isolated PostgreSQL API and worker scenarios and seven Chrome scenarios. Next production build passed with Webpack. Turbopack could not bind a local port. Google responses were simulated in worker tests. Browser tests checked redirects and denial without granting access. Live consent, delivery, spreadsheet writes and full CI remain unverified.

## Previous Google Sheets checkpoint

[Google Sheets](GOOGLE_ACTIONS.md) supports reading ranges, appending rows and updating cells. This branch includes Gmail. Both branches are local. Passed 34 type checks (27 cached), 386 tests across eight suites, 13 isolated PostgreSQL/Redis scenarios, six Chrome tests, Next production build, workspace boundaries and Compose validation. Chrome checked consent redirects and saved drafts. Worker tests simulated Gmail sending and Sheets appending. Reads and updates used transport fixtures. No live Google consent, provider writes, deployments or full CI run. Review the required service scopes before live testing.

## Previous Gmail checkpoint

[Gmail Send Email](GOOGLE_ACTIONS.md) is ready for review. Passed 34 workspace type checks (28 cached), 382 tests across eight suites, three isolated browser tests, Next build, Compose and boundaries. The isolated Gmail worker test passed with and without Redis. Provider responses were simulated. No deployment, Google consent or real mail.

## Previous OAuth checkpoint

[Google OAuth](OAUTH.md) is implemented through identity verification. Four local branches are stacked on main at `42e48bc`. No push, live consent, app registration or deployment took place. Migration 1797720000000 runs at API startup. The Google connection stays disabled without client settings. On this branch 34 type checks (32 cached on the last pass), 369 tests across eight suites, 11 isolated database tests, eight Chrome scenarios, Next production build, boundaries and Compose passed. Google exchange and renewal were simulated. Browser checks stopped at the authorization redirect and tested denial. Full CI has not run.

## Earlier checkpoints

[GitHub issue polling](GITHUB_TRIGGER.md) is ready for review. All three feature branches are local and stacked. No remote changes or live provider registrations. 34 workspace type checks (27 cached), 358 tests across seven suites, ten isolated PostgreSQL tests, six Chrome cases, Next production build, boundaries and Compose passed. Provider calls used simulated responses. Chrome checked the enabled polling control without activating an external request. Database tests exercised concurrent schedulers, overlapping snapshots, revocation, backoff and execution. Verify real provider pagination on an approved repository before deployment.

[Slack Trigger](SLACK_TRIGGER.md) is ready for review with migration 1797710000000. Passed 355 package, API and web tests, eight isolated PostgreSQL tests, five browser cases plus configured Slack redelivery with a worker, workspace type checks, Next build, boundaries and Compose. No live Slack app was used.

[GitHub Trigger](GITHUB_TRIGGER.md) is ready for review. Migration 1797700000000 runs before the scheduler. No live hook was provisioned. Podman remains on main. Workspace type checks, the Next production build, boundaries, Compose validation, 342 package and web tests, nine isolated PostgreSQL tests and four Chrome scenarios passed. Registration and cleanup used simulated GitHub access. The browser check covered publication and an unavailable HTTPS endpoint.

## Previous public site and workspace work

Before launch, set `ORCAUSE_PUBLIC_ORIGIN` to the intended host and rebuild the web image. Verify public metadata and the handoff into the authenticated workspace on that host. Conversion logging defaults to off. See [configuration and reporting](MARKETING.md) and [the proxy decision](DECISIONS.md#public-marketing-routes--2026-12-29). Only the web container needs a rebuild for these changes.

The [landing page](../apps/web/app/orcause) at `/orcause` starts the local order fulfillment simulation in one click. The library stays at `/`. Opening the builder starts the original `order-starter` with default inputs. Feature and integration demos, a searchable developer portal and eight guides are public. Pricing, licensing and integration counts are omitted pending confirmation. No database, worker or API changes are required.

Verified the production build, 255 web tests, 11 marketing tests with event logging enabled, boundary checks, Compose configuration and all 12 [marketing browser tests](../apps/web/e2e/marketing.spec.ts) in both Chrome and Firefox. Checked widths from 360 to 1920 pixels. All 14 sitemap entries served canonical links and 1200 × 630 PNG previews on an isolated production-mode web server. Private paths and anonymous event posts with logging disabled returned 401. With logging enabled, valid events returned 204 and invalid bodies, unknown names, cross-site requests and privacy signals were rejected. No authenticated workspace or live worker test was performed for these pages.

The merged workspace refinements cover execution selection, animated overlays, expression editing and analytics rankings. **Only the builder’s workflow output format keeps segmented tabs.** Other horizontal tab lists follow Workflow collections.

Phases 61–65 add the shared inbox, template collections and setup, library organization, command search and categorized settings. See [progress](PROGRESS.md), [API contracts](../apps/api/README.md#workspace-notifications) and [decisions](DECISIONS.md). The optional HTTP demo shares the worker network. When replacing a worker with the demo enabled, recreate the demo alongside it to avoid a Podman dependency conflict. The notification feature introduced migration 1797620000000. Keep existing volumes. Verification used disposable services.

Analytics links to executions using UTC queue dates, optionally narrowed by outcome, finished status or workflow. Compare loads the preceding UTC period. See [report helpers](../apps/web/features/analytics/report.ts) and [the SQL query](../apps/api/src/modules/executions/queries/analytics.query.ts) for the scope of the data.

[Home](../apps/web/features/workflows/WorkflowLibrary.tsx) now defaults to a grid of workflow previews. The user's saved list preference still wins. [WorkflowEntry](../apps/web/features/workflows/WorkflowEntry.tsx) renders a single result in either view. [WorkspaceShell](../apps/web/components/layout/WorkspaceShell.tsx) owns grouped navigation, mobile drawer, theme switch and command search across workspace routes including Design system. The full-screen builder keeps its own toolbar. Shared header and filter styles live in `@workflow/ui`.

The [phase summary](PROGRESS.md) covers editor and mapping improvements, execution replay, canvas transitions, workflow previews, global Motion and accessibility. Grid previews require the new [thumbnail endpoint](../apps/api/README.md#workflow-operations) on the API and a matching web build. No migration or configuration change is required. See [frontend ownership](FRONTEND_ARCHITECTURE.md) before modifying replay or animations.

## Earlier milestones

[Group By, Flatten, Date & Time and Text](TRANSFORMATIONS.md) are implemented with a shared [inspector](../apps/web/features/workflow-builder/inspector/TransformSettings.tsx), [transformations](../packages/node-definitions/src/transformations/transform.ts) and [executor factory](../packages/nodes/src/transformations/transform.ts). The worker and browser use the same transformations. No migration or new service.

[Join](JOIN.md) adds reusable [named inputs](../packages/node-definitions/readme.md#input-ports), a [hash join](../packages/items/src/join.ts), [inspector](../apps/web/features/workflow-builder/inspector/JoinSettings.tsx), [executor](../packages/nodes/src/flow-control/join/execute.ts) and History counts. Existing edges default to `in`. No new migration. Each side supports one scalar match key.

[Append Collections](../packages/items/README.md#try-append-collections) combines active branches in source ID order and reindexes their rows. The [inspector](../apps/web/features/workflow-builder/inspector/AppendPreview.tsx) supports ascending and descending order, local previews and recorded output. History reports active collections and output items. No additional migration.

[Loop Over Items](LOOP_OVER_ITEMS.md) processes ordered inline steps and emits one collection. The [journal](../packages/orchestrator/src/loop-journal.ts) stores completed batches under the run lease. The [migration](../packages/database/src/migrations/1797540000000-loop-batches.ts) was verified on the local Podman database after updating main. Arbitrary subgraphs and per-item HTTP calls remain out of scope.

[Aggregate](../packages/items/README.md#try-aggregate) adds grouped and overall [summary calculations](../packages/items/src/aggregate.ts), a [metric editor](../apps/web/features/workflow-builder/inspector/AggregateSettings.tsx) and input and output counts in History. No migration or new service.

[Remove Duplicates](../packages/items/README.md#try-remove-duplicates) compares [item values](../packages/items/src/remove-duplicates.ts) or selected fields. See the [inspector](../apps/web/features/workflow-builder/inspector/DuplicatePreview.tsx) and [leased execution test](../tests/integration/remove-duplicates.test.ts). No migration or new service.

[Limit](../packages/items/README.md#try-limit) adds first and last slicing, a [live preview](../apps/web/features/workflow-builder/inspector/LimitPreview.tsx), a [worker handler](../packages/nodes/src/transformations/limit/execute.ts) and kept and excluded counts in History. No migrations or new services.

[Sort](../packages/items/README.md#try-sort) uses the restructured [items package](../packages/items/src), [rules](../packages/node-definitions/src/transformations/sort.ts), [inspector](../apps/web/features/workflow-builder/inspector/SortRules.tsx) and [executor](../packages/nodes/src/transformations/sort/execute.ts). Filter and Sort use the same item field grammar and sample preview chain. No migration or new service.

[Filter](../packages/conditions/README.md) uses a [shared predicate](../packages/node-definitions/src/transformations/filter.ts), [item collections](../packages/items/src/index.ts), [inspector](../apps/web/features/workflow-builder/inspector/FilterRules.tsx) and [executor](../packages/nodes/src/transformations/filter/execute.ts). Successful run detail adds optional itemCounts. No migration.

[Split Out](../packages/items/README.md) shares the collection constructor between the [preview](../apps/web/features/workflow-builder/inspector/SplitOutPreview.tsx) and [executor](../packages/nodes/src/transformations/split-out/execute.ts). The [integration test](../tests/integration/split-out.test.ts) checks preview, publication, leased execution and history. No migration or new service.

[Switch](SWITCH.md) adds editable output ports through the [shared registry](../packages/node-definitions/src/core/registry.ts). Review the [rules UI](../apps/web/features/workflow-builder/inspector/SwitchRules.tsx), [executor](../packages/nodes/src/flow-control/switch/execute.ts) and [integration test](../tests/integration/switch.test.ts). There is no new migration or service.

The [Schedule Trigger guide](SCHEDULE_TRIGGER.md) covers presets, custom cron, time zones, previews and activation. The [standalone scheduler](../apps/api/src/scheduler.ts) uses the API image and the [schedule service](../packages/triggers/src/schedules.ts). The [migration](../packages/database/src/migrations/1797530000000-schedules.ts) adds schedules and occurrence records. The [inspector](../apps/web/features/workflow-builder/integrations/SchedulePanel.tsx) separates draft previews from the live version. Each overdue schedule admits one occurrence and advances to the next future match. Previously admitted runs can overlap.

The [webhook guide](WEBHOOK_TRIGGER.md) covers setup, sample capture, live delivery and troubleshooting. The [package reference](../packages/triggers/README.md) describes the API, transaction boundaries and deployment. The [service](../packages/triggers/src/webhooks.ts), [API](../apps/api/src/modules/webhooks/webhooks.controller.ts), [migration](../packages/database/src/migrations/1797520000000-webhooks.ts), dedicated credential kind, [inspector](../apps/web/features/workflow-builder/integrations/WebhookPanel.tsx) and worker handler are implemented. A saved draft supports one-shot test capture. Only explicit activation connects a published version to the live endpoint.

[HTTP Request](../packages/nodes/readme.md#http-request) is registered. [Builder settings](../apps/web/features/workflow-builder/integrations/HttpSettings.tsx) use the server's approved targets and metadata-only credential list. The [executor](../packages/nodes/src/integrations/http-request/execute.ts) receives access through the [leased handler](../packages/orchestrator/src/http-request.ts). No migration was required. An empty target list disables outbound requests.

[Credential storage and rotation](../packages/credentials/README.md), [migration](../packages/database/src/migrations/1797510000000-credentials.ts), [management API](../apps/api/README.md#credentials) and [web UI](../apps/web/features/credentials) are implemented. HTTP Request consumes credentials only during leased execution. The setup is optional for existing workflows.

[Field mapping](../packages/expression-editor/src/field-mapping.ts) and the [mapper UI](../packages/expression-editor/src/FieldMapper.tsx) use recorded outputs and the same shared path rules as autocomplete. Mapping changes the expression in one undoable edit. No API or database changes.

[ExpressionField](../apps/web/features/workflow-builder/expressions/ExpressionField.tsx) supports field autocomplete with keyboard navigation. [Shared completions](../packages/expressions/src/index.ts) use the same data source and upstream restrictions as live previews. The list shows up to 40 matching keys and types. See [usage](../packages/expressions/README.md#field-autocomplete). No API or database changes.

[Live preview](../apps/web/features/workflow-builder/expressions/ExpressionPreview.tsx) uses [in-memory samples and snapshots](../apps/web/features/workflow-builder/expressions/expression-preview.ts). Test captures the last graph's emitted ports. History → Use for previews selects a terminal run. The sample override replaces only `$json`. The shared result mapper returns an optional `executionId` so tests can resolve the real temporary ID. Older responses lack that field. No schema migration.

[Expression editor](../apps/web/features/workflow-builder/expressions/ExpressionField.tsx) uses the shared suggestion helper and the graph package for ancestor lookup. [Parser](../packages/expressions/src/parser.ts) recognizes quoted delimiters without changing fixed mode. The web workspace now depends directly on `@workflow/expressions`. No database change.

[Canvas annotations](../apps/web/features/workflow-builder/canvas/AnnotationsLayer.tsx) support inline editing, colors, resizing notes, grouping and moving selected nodes, undo and fit. [Draft persistence](../apps/api/src/modules/workflows/services/workflow-draft.service.ts) uses versioned JSONB with a new migration. See [API limits](../apps/api/README.md#workflow-operations). Annotations stay outside execution graphs.

[Auto-layout](../apps/web/features/workflow-builder/canvas/auto-layout.ts) uses `@workflow/graph` directly in the web workspace. Run it from the toolbar, the canvas menu or Shift+A. It changes positions across the workflow as a single undoable layout edit. It fits the view and leaves execution order, port wiring and graph data intact. The arrangement reduces crossings but cannot guarantee that all curves avoid all tiles.

[Alignment](../apps/web/features/workflow-builder/canvas/alignment.ts) uses React Flow measurements or the 204 × 88 tile size. The builder converts a six-screen-pixel tolerance to flow coordinates. Dragged nodes share one translation. The palette uses the same calculation. Guides and the magnet preference are transient per workspace. The [Arrange menu](../apps/web/features/workflow-builder/canvas/AlignmentControls.tsx) applies each layout as one undoable change without invalidating execution badges.

[Palette gestures](../apps/web/features/workflow-builder/canvas/usePaletteDrag.tsx) use pointer capture. The compact drawer stays mounted and hides during a drag. The [drop rules](../apps/web/features/workflow-builder/canvas/palette-drop.ts) route an empty canvas drop to the existing add action using React Flow coordinates. A connection drop reuses the store's edge insertion action. Conditions open a branch chooser before editing. Triggers and outputs cannot split a connection.

[Canvas menus](../apps/web/features/workflow-builder/canvas/CanvasMenu.tsx) handle the canvas, nodes, selections and connections. The edge plus button opens the same insertion choices as right-click. [Edge insertion](../apps/web/features/workflow-builder/canvas/edge-insertion.ts) validates the replacement graph before the Zustand store records one undo step. It preserves the original source port and target input order, makes room in tight layouts and selects the new node. Condition insertion requires a choice of outgoing branch. The other branch is available for manual wiring.

[Multi-selection](../apps/web/tests/multi-selection.test.mjs) uses React Flow node selection flags in Zustand. Only a single selection has an inspector target. Group moves keep existing connections. Clipboard operations retain relative positions and internal edges, remap internal expression references and select the copies. Reconnect external inputs after pasting. A paste that would introduce a second trigger or exceed graph limits is rejected in full.

The [builder](../apps/web/features/workflow-builder/Builder.tsx) and API now use [shared graph checks](../packages/contracts/src/workflows/validation.ts). The canvas shows validation status and lets users focus a node from the issue list. The store rejects invalid connections before history changes. Save accepts structurally sound incomplete drafts. Existing published versions and database schemas are unchanged.

[Editor controls](../apps/web/features/workflow-builder/toolbar/EditorControls.tsx) use the workspace Zustand store for undo, redo, single-node and group copy, cut, paste, duplication and deletion. Ctrl or Cmd + S invokes the existing Save action. History and clipboard reset on reload. [History tests](../apps/web/tests/editor-history.test.mjs) cover grouped typing and dragging, saved revisions and clipboard limits.

The [canvas](../apps/web/features/workflow-builder/canvas/Canvas.tsx) uses solid node surfaces, screen-sized actions and animated execution paths. [Route mapping](../apps/web/features/workflow-builder/nodes/node-status.ts) checks the emitted output port before highlighting an incoming merge edge. Only the editor changes. Existing drafts and workflow versions use the same graph format.

The [builder store](../apps/web/features/workflow-builder/stores/builder-store.ts) holds the editable graph and shared UI state for one workspace. [Query hooks](development/README.md#calling-workflow-apis-from-react) own requests. Run `bun install --frozen-lockfile` on a fresh checkout. The saved draft format and server contracts are unchanged.

The [canvas](../apps/web/features/workflow-builder/canvas/Canvas.tsx) shows live worker attempts, completed previews and matching history dispatches. [Status mapping](../apps/web/features/workflow-builder/nodes/node-status.ts) infers skipped paths from missing output ports and marks unattempted nodes skipped at termination. Graph edits clear badges while moving nodes preserves them. No schema or API changes.

The [Next.js web workspace](../apps/web) has a [home page](../apps/web/features/workflows/WorkflowLibrary.tsx) and a searchable [design system gallery](../apps/web/features/design-system) with 52 examples at `/design-system`. The [builder](../apps/web/features/workflow-builder) at `/builder` opens an order-routing example or the last manually saved browser draft. Resize or collapse the palette, inspector and results. At 920px and below the side panels become sheets. Test workflow uses a temporary API preview with the caller’s credentials. Save persists to PostgreSQL. Publish freezes the saved revision and Run dispatches its version to the queue. The folder menu opens saved workflows, a new graph or a fresh order fulfillment example via `/builder?workflow=order-starter`. Reloading `/builder?workflow=<id>` loads the current version and its latest worker result. Open the **History** tab next to **Execution results** to view older runs across all published versions. Select a run and expand a node to inspect incoming values and attempts. Active selections refresh every two seconds while History is visible. Switching tabs keeps the selected run and expanded node. Starting a test or run switches to Execution results. History offers **Retry from failed node** for failed runs with an API-provided failedNode. It selects the returned run, keeps the original version and input, and identifies reused upstream outputs. Retry delivery resubmits the queued retry ID. The toolbar replaces Run with Cancel run when a worker run is dispatched or a reopened run is confirmed active. This sends cancellation immediately. History also offers inline confirmation for a selected active run. The builder fetches the selected run again after cancellation or a conflict. **Rerun** opens an inline form. Same input omits the override, while Edit input validates a replacement JSON object, including an explicit empty object. History selects and tracks the returned run. A delivery retry uses its existing ID.

Four branches were renamed locally and on GitHub without changing their tips. Their current names are `restructure-codebase`, `workflow-execution-engine`, `workflow-expressions` and `workflow-run-transition-history`. Use descriptive kebab-case names for new branches and follow the branch rule in [AGENTS.md](../AGENTS.md).

**Traces** and **Logs** share the selected run with History. Traces shows run-scoped Tempo spans with expandable timing and attempt details. Both views use the same polling and refresh controls. Both poll visible active runs and briefly check for late entries after completion. **Logs** shows filtered API and worker events. Empty or unavailable logs fall back to a labeled timeline. See [architecture](ARCHITECTURE.md) for access and retention.

**Metrics** shares run selection with History, Logs and Traces. It derives per-run and per-attempt times from the saved execution records. Active runs refresh every 2.5 seconds while visible. Expand node rows for individual attempt outcomes and durations.

The builder uses the shared Lexisync Light and Lexisync Dark themes. [Node symbols](../apps/web/features/workflow-builder/nodes/NodeGlyph.tsx) use neutral foreground and surface tokens across the editor and history. Below 60% zoom the canvas simplifies captions. Open the zoom percentage menu for presets, actual size, selection focus or workflow fit. Stored coordinates and port IDs are unchanged.

## Verification

The final build and type checks passed across 34 workspaces (31 and 32 cached respectively). Four targeted Playwright cases passed. The isolated Redis and PostgreSQL suite passed all 58 tasks (22 cached), including 74 integration tests and eight limiter tests. The independent client race admitted three of 40 reservations. The browser scenario exercised HTTP 429, Results, a real worker and scheduler on loopback. Slack and GitHub tests use fixtures. No live provider traffic was required.

### Previous OAuth checks

The workspace build passed (33 tasks, 8 cached). Boundaries and type checks passed. The isolated PostgreSQL and Redis suite passed including 74 integration tests. Four targeted Playwright cases passed for GitHub, Slack and OAuth. The browser test inspects the redirect without following it and exercises denial. API tests simulate successful grants, rotation and GitHub worker calls. Live account consent, real provider operations and production reverse-proxy behavior remain unverified.

### Previous SDK checks

At `54b9352` plus the phase 10.10 changes, all 31 typecheck and 31 build tasks passed (18 and 17 cached respectively). The full suite passed 529 tests across 52 Turbo tasks with 21 cached prerequisites. That includes 71 integration tests with disposable PostgreSQL and Redis. The boundary check covered 31 workspaces and ran three script tests including the generated CLI fixture. Four targeted Chrome tests passed using an isolated stack with the worker and runner. The SDK scenario edited a generated control, published a mixed legacy and pinned graph and verified the final collection. The full browser suite was not run. Temporary services were stopped.

Biome passed on repository files. The unfiltered lint command still reports the 11 unrelated errors in local Motion skills, the ignored webhook demo and generated Playwright results.

### Earlier Code checks

On `6547460` plus phase 9.9, the full suite passed 512 tests including 71 integration tests using disposable PostgreSQL and Redis (50 Turbo tasks, 22 cached prerequisites). Typecheck and production build each passed 30 tasks, 27 cached. Boundary checks and Compose validation passed. Five isolated Chromium tests passed with the real preview API, worker, scheduler and runner, including the three Code cases, Human Approval and Wait for Webhook. The final API, worker and runner images passed a Podman smoke test on a disposable socket volume. The API transformed a value and the worker repeated it after a forced runner crash. Clients mounted the volume read-only and all three containers had networking disabled. A live stack upgrade and multi-tenant security review were not performed. Biome passed on repository files. The broad `bun run lint` command also scans local skill documents, an ignored demo sender and generated Playwright output. These produced 11 errors outside the change.

On `d91b8c8` plus local approval changes, 28/28 typecheck tasks and 47/47 test tasks passed (25 cached in each). The suite includes 258 web, 38 node, 11 API and 71 integration tests. Disposable PostgreSQL and Redis covered migrations, OpenAPI routes and schemas, reviewer access, concurrent decisions, cancellation, timeout and recovery. The [approval browser test](../apps/web/e2e/human-approval.spec.ts) and [callback browser test](../apps/web/e2e/wait-for-webhook.spec.ts) passed in Chrome against an isolated API, scheduler and worker. The rest of the browser suite was not run. The order review example passed the web importer and graph validation.

API, worker and production web builds, boundary checks and quiet Compose validation passed. Biome passed on 984 repository files. The unfiltered lint command still reports 11 errors in local Motion skills, an ignored webhook demo sender and generated Playwright output.

### Earlier callback checks

On `d65c074` plus the local callback work, 28/28 typecheck tasks and 47/47 test pipeline tasks passed (21 cached in each). Coverage included 257 web, 36 node, 10 API and 68 integration tests with isolated PostgreSQL and Redis. All three migration tests passed. The [callback browser test](../apps/web/e2e/wait-for-webhook.spec.ts) passed twice in Chrome on the production web build with one worker and a scheduler. It covers publishing, both callback URL fields, a 202 reply, a duplicate 410 and the same run completing. API and worker builds and boundary checks passed. The remaining browser suite was not run for this change.

Biome passed on 968 tracked and new project files. The unfiltered `bun run lint` reported 11 errors in local Motion skill files, the ignored webhook demo sender and generated Playwright results. These are outside the callback change. All 50 new relative documentation links resolved. The isolated test containers were stopped.

### Earlier child execution checks

On `260f9af` plus the local sub-workflow changes, all 28 typecheck tasks passed (20 cached), as did all 47 test pipeline tasks (22 cached dependencies). Tests included 256 web, 10 API and 64 integration cases using isolated PostgreSQL and Redis. All three migration checks, API and worker builds, production web build and workspace boundaries passed. The [targeted Chrome test](../apps/web/e2e/sub-workflow.spec.ts) selected a version, published the parent, ran both workflows with one worker, checked output and navigated to the child. The remaining browser suite was not run for this change.

### Earlier workspace checks

The follow-up to `799c9c4` passed a production Next.js build, 28 typecheck tasks (23 cached), 269 unit tests, Biome and workspace boundaries. Targeted Chrome runs passed 16, 9 and 7 cases with overlap on disposable services. They covered partial bulk selection and real worker retries and cancellations, closing and reopening overlays, focus return, responsive settings, analytics table alignment, expression sizing, reduced motion and the segmented output exception. The full browser suite was not run.

The interface refinements after `fe8964b` passed the production web build, all 28 typechecks (23 cached), workspace boundary checks, tracked-file Biome checks and 269 unit tests across web, UI, data viewer, expression editor and node forms. Thirteen targeted Chrome checks passed using disposable services and real worker executions. Five of these passed again after adjusting keyboard order and adding assertions for narrow drawers and reduced motion. The full browser suite was not run for this revision.

Phase 65 was verified on `a6e9006` plus the changes in `fe8964b`. All 28 typecheck tasks passed (26 cached) and all 47 test pipeline tasks passed (26 cached dependencies). Test runs included 244 web tests, 10 API tests and 59 integration tests with disposable PostgreSQL and Redis. All 28 workspace boundaries passed. The API and production web builds passed. All 62 Chrome tests passed on the build before the final cross-tab and read-only search changes. A fresh production build and eight targeted Chrome checks passed after those changes, including preference transfer across tabs, search, mobile settings and a live worker run. The narrow Data management layout was corrected after a horizontal overflow failure. The settings mobile snapshot was regenerated and inspected. Tracked files passed Biome. Unfiltered local lint reported unrelated skill files, the local webhook demo and generated Playwright results.

### Earlier Phase 60 verification

The Phase 60 work on `17188fe` passed the web production build, 240 web tests, 10 API tests, workspace typechecks and boundary checks, plus four isolated PostgreSQL tests covering execution history, analytics, credential metadata and dependency records. Nine targeted browser checks passed across two Chrome runs, including bulk retry and cancellation, credential rotation and revocation, and graph navigation, with an isolated API, scheduler, worker, PostgreSQL and Redis. A first graph test found the canvas intercepted clicks. Explicit card pointer handling fixed it. The full browser and integration suites were not run.

### Earlier motion verification

The Motion changes on `d7d5be6` passed the production web build, web typecheck, 238 web tests, boundary checks, Biome on changed web files and 15 targeted Chrome tests against isolated services. These covered interrupted navigation, keyboard disclosures, reduced motion, persistent navigation, worker execution, analytics and canvas interactions. The full browser suite was not run.

### Earlier persistent navigation verification

The shared workspace layout on `3a6f06b` passed the web production build, web typecheck, 238 web tests, boundary checks and seven targeted Chrome tests using isolated services. Checks covered sidebar and header identity while Analytics data was delayed, command navigation, compact and mobile layouts, version history and chart drill-downs. The version history check passed separately after capturing the sidebar before opening the modal menu. The full browser suite was not run.

### Earlier Phase 56 verification

Phase 56 on `0cee5f5` passed the production web build, 238 web tests, workspace boundaries, 28 typechecks (25 cached on the final pass), Biome and the isolated feed test (69 assertions). All five targeted Chrome tests passed together with temporary PostgreSQL, Redis, API, scheduler and worker services. Checks included mobile layout, worker comparison, sorting and drawer navigation, report ranges, chart links and browser Back. Back initially lost the comparison and duration clicks depended on hover. Next.js route updates and direct SVG links resolved these issues. Full end-to-end and integration suites were not run.

### Earlier execution center verification

Phase 55 on `cd074e2` passed the production web build, 235 web tests, 28 workspace typechecks (20 cached), boundary checks and the isolated annotation/feed integration test (68 assertions). Chrome checks covered worker comparison, workspace navigation and execution filters, resize, timeline and mobile layout. The first new check expected CSS capitalization in raw text and passed on rerun with a case-insensitive match. Local development services were left untouched.

### Earlier analytics verification

Analytics on top of `103b2a5` passed the production build, 235 web tests, Biome on the changed web files, the workspace boundary checks and two targeted Chrome tests. The isolated worker test published and ran a template, inspected Analytics and switched UTC ranges, including a no-data day. Synthetic previews covered both themes, 90-day and sparse data, unfinished runs and widths down to 320px.

### Earlier workspace verification

The workspace pass on top of `5f050da` passed the production web build, web and UI typechecks, 232 web tests, 13 shared UI tests and Biome on changed source files. Six targeted Chrome tests passed with isolated PostgreSQL, Redis, API and worker services. They covered stepping and comparing worker runs, mobile settings, shared controls and theme, the workflow library, reduced motion and cross-page navigation. The reviewed mobile Settings baseline reflects full-width selectors. Additional manual Chrome checks used synthetic workflow diagrams in both themes. These tests ran separately from the development stack.

### Earlier inspector verification

The inspector changes passed the web production build, 232 web tests and 13 targeted Chrome tests in two batches using isolated services. Chrome covered long Switch routes, named Join inputs, the Webhook settings shortcut, parameter search, breakpoint sync and keyboard switching. The drawer was checked at 815 × 573 and 320 × 568 in a desktop browser. Physical touch and screen reader verification remain open.

After the rebuild, all 12 local services started. The API health and workflow thumbnail routes returned HTTP 200. A fresh Chrome session verified the sample node path and table output, timeline replay and exit, library grid thumbnails and reduced motion without page errors. This smoke test used preview execution and did not queue a worker run.

The Phase 54 build passed. All 28 workspace typechecks passed (13 cached), plus boundary checks and Biome on the affected files. Tests passed for web (232), API (10), UI (13), expression editor (4) and data mapping (4). The API tests require permission to bind local ports. The 40-test Chrome run passed against an isolated API, scheduler, worker, PostgreSQL and Redis. After refining the narrow header, a fresh production build and seven focused Chrome tests passed including an additional mixed-array keyboard and drag case. Both runs used disposable services. No physical device, hosted CI or screen reader checks ran.

### Earlier phase results

On 2026-12-27 the Phase 46–47 production web build passed. The final Chrome run on `3726876` passed all 20 tests against disposable PostgreSQL, Redis, API, scheduler and worker services. It saved and published an Order routing workflow and checked the nested mapped amount returned by the worker. Earlier runs exposed timing issues during initial canvas fitting and a missing Save step in the worker test. The tests now wait for stable node positions, check the selected name and save before publishing.

The affected suites passed 227 web, 34 node, 16 expression, 4 expression editor, 4 data mapping, 4 node form and 10 API tests. All 28 workspace typechecks passed (13 cached), as did a fresh web typecheck after the test helper change, boundary checks, tracked-file Biome and Git whitespace checks. The broader `bun run lint` includes local untracked skill markdown and an ignored webhook demo script with pre-existing formatting errors. No full database integration suite or deployment rebuild in this pass.

On 2026-12-27, the Phase 45 working tree on `df4e270` passed 27 workspace typechecks (8 cached), 27-workspace boundary checks, Biome on changed files, 225 web tests, 4 shared form tests, 10 API tests and a production Next.js build. All 17 isolated Chrome scenarios passed, including a worker run, parameter search and panel persistence, keyboard wiring and disconnection, replacement and undo, and nested group resizing with server save and reload. No physical touchscreen or screen reader verification yet.

On 2026-12-27 the Phase 42 changes on `801fc15` passed the frozen offline install, a production Next.js build and all 27 Turbo typechecks (25 cached on the final run). Boundary checks covered 27 workspaces. Tests passed for web (217), UI (13), node forms (4), the expression editor (2) and the API (10). All 13 isolated Chromium scenarios passed against disposable local services. They cover worker runs, conflicting autosaves, focus restoration, loose connections, rerouting, undo, retained edits across tabs and a bypass followed by a full preview. The contracts and node definitions packages have typecheck scripts only.

The Lexisync follow-up on `17cdbe3` passed the frozen offline install, production build, 26 typechecks (22 cached), boundary checks, 210 web tests, 10 UI tests, two expression editor tests and eight isolated Chromium scenarios. The mobile settings baseline was regenerated for the font change. A separate local screenshot review covered the showcase, editor, settings, library and executions.

On 2026-12-26 the Phase 37 working tree on `06cf390` passed the production Next.js build, 26 typecheck tasks (22 cached), boundary checks, 210 web tests, 10 UI tests and eight Chromium scenarios using disposable PostgreSQL and Redis with a local API, scheduler and worker. A separate temporary screenshot pass covered the library, builder, settings, executions and showcase at selected widths from 390 to 1440px across both themes. Hosted CI and manual screen reader verification remain outstanding.

At bc5dbc2 the frozen offline install, boundary checks, tracked-file Biome checks and production Next.js Turbopack build passed. All 26 typechecks passed (25 cached on the final run), along with 40 non-integration Turbo tasks (22 cached), 57 isolated integration tests and seven local Chromium scenarios. The new scenario checks expression field mapping, preview, Escape and Apply. Hosted CI remains unverified.

To repeat from the repository root with a working Podman socket, local Chrome, Bun, Node and ports 26301/26302 free, use a development environment without production credentials. The harness starts its own disposable database and Redis, API, worker, scheduler and Next server.

```sh
bun run --cwd apps/web build
(cd apps/web && CHROME_BIN=/usr/bin/google-chrome bun run test:e2e)
```

### Earlier verification

At `0cc6712`, 203 web tests passed and 24 typecheck tasks succeeded (22 cached). The non-integration Turbo run passed 36 tasks (20 cached) before the final comparison refinement. All 57 integration tests passed with disposable PostgreSQL and Redis, including direct leased execution and migration round trips. Boundaries and tracked-file Biome passed. Root lint also includes unrelated local skill and demo files with formatting errors. Host Turbopack could not bind a port. A clean Podman production build passed and a temporary web container in local access mode returned HTTP 200 on /, /builder, /templates, /executions, /credentials and /versions. Interactive browser testing and live scheduler-to-worker delivery remain unverified.

At `9cb5206`, 194 web tests and 10 API tests passed. All 24 typecheck tasks passed (16 cached) despite sandbox warnings from the shell version manager. Boundary checks and the web production build passed. HTTP checks returned 200 on /, /executions, /credentials, /versions and /builder. The temporary preview was stopped. A targeted integration test passed 28 assertions with disposable PostgreSQL and Redis, including rename conflicts, invalid requests, scoped listing and run filters. Browser control was unavailable. No interactive walkthrough or live worker test for these changes.

On `f12d7cf` plus Metrics, all 170 web tests and typecheck passed. Isolated Chrome checks used synthetic data at 390, 788 and 1240 pixels in light and dark themes. The temporary fixture was removed. No live worker or telemetry service was tested for this redesign.

On `72622f5` plus the inspector, web typecheck and 167 web tests passed. Isolated Chrome checks covered the 788px drawer and 1440px desktop layout, both themes, inline rename, selection changes, validation and retry settings.

On `27f1523` plus the palette, web typecheck and 164 web tests passed. Isolated Chrome checks used a temporary Next.js development server for toolbar widths from 320 to 1440 px, both themes, drawer search, category collapse, favorites and recent additions after reload. No worker or database checks were required for this UI change.

On `bc7b30a` plus Respond to Webhook, 39/39 Turbo tasks passed uncached at concurrency 3 with disposable PostgreSQL and Redis, including 161 web and 57 integration tests. The production build passed 25 tasks with 22 cached. Boundary checks passed. A separate live API and BullMQ worker returned the same custom 201, JSON and header twice for one authenticated event with one successful workflow run. The temporary services were removed. No manual browser walkthrough was performed. Repository lint flags unrelated import ordering in `.env.webhook-demo/send.mjs`.

## First next action

Verify the Notion subscription setup against an approved test workspace. Use a narrow page filter and compare one delivery with the queued run. Then test app-created Drive files, Gmail metadata, and an isolated Sheets range. Review service-specific limits in the guides before enabling real accounts.

## Refresh this file at the next stopping point

Replace this snapshot with the new date, last verified revision and branch, completed user objective, deliberate exclusions, current local changes, exact checks and failures, runtime state, blockers and next executable step. Link new decisions and move finished roadmap items into progress. Record only synthetic examples, never tokens, raw logs or private data.
