# Implementation progress

Last reviewed 2027-01-02 on `workflow-google-sheets-trigger`. [Handoff](HANDOFF.md) gives the stopping point.

## Phases 43–50 · Provider events and files

- 43 added [Notion Trigger](NOTION_TRIGGER.md), signed page events, activation, a builder preview and a starter workflow.
- 44 added [Microsoft profile OAuth](MICROSOFT_OAUTH.md) and a migration for encrypted grants. Additional Microsoft services still need separate permissions and nodes.
- 45 added explicit [Google service choices](GOOGLE_ACTIONS.md#additional-opt-in-permissions). Calendar has a permission only.
- 46 added [bounded binary envelopes](../packages/binary/src/index.ts) for small files.
- 47–50 added [Drive actions and change polling, Gmail inbox events and Sheets row polling](GOOGLE_ACTIONS.md). Synthetic providers exercise the scheduler and worker logic. External consent and live delivery remain unverified for these additions.

## Phase 42 · Notion OAuth

[Connect Notion](OAUTH.md#notion-account-setup) supports page selection, identity checks, encrypted renewal, same-installation reconnect and local disconnect. Worker tests exercise approved and denied reads, target changes and revocation. Automated tests used simulated providers. A separate live test confirmed Notion consent through the HTTPS callback relay and a worker read of an approved page. A missing page share initially returned 404.

## Phase 41 · OAuth refinement

[GitHub, Slack and Google connections](OAUTH.md) now share provider metadata and action checks. Google reconnect can add services while retaining existing grants. Refresh rejects permission changes, reconnect and disconnect invalidate stale attempts, and Credentials surfaces approval choices, expiry and on-demand identity checks. [SDK declarations](INTEGRATION_SDK.md#oauth-action-declarations) preserve manual GitHub and Slack credentials. Live consent and provider-side recovery remain staging checks.

## Notion actions · 2027-01-02

Phase 40. Approved Notion pages support metadata reads, paginated top-level block text and optional paragraph appends. All 35 typechecks, boundaries, production web build, 14 PostgreSQL migration tests and isolated Notion draft, reload and publish browser test passed. Provider requests used synthetic responses. Podman namespace setup was unavailable for the final pass, so PostgreSQL 17 ran on loopback.

## Telegram Trigger · 2027-01-02

Phase 39. One subscription per bot consumes new and pending messages for an approved chat. Checkpoints advance with run admission. Injected delivery tests and all workspace typechecks, web, node and trigger suites passed.

## Telegram actions · 2027-01-01

Phase 38. Telegram profiles allow bot identification, scoped chat inspection and opt-in plain text sends. Injected Bot API tests, all workspace typechecks and web, node and trigger suites passed.

## Discord actions · 2027-01-01

Phase 37. Discord bot profiles allow channel lookup, bounded message history and opt-in sends with mentions suppressed. Injected requests covered permissions, projection, redirects, token echoes and size limits. Workspace typechecks and boundaries passed.

## S3 Trigger · 2027-01-01

Phase 36. Dedicated SQS queues deliver scoped object creation or removal events. The scheduler settles after database admission. Signed SQS fixture covered rollback, replay, commit and prefix mismatch. All workspace typechecks and web, node and trigger tests passed.

## Amazon S3 actions · 2027-01-01

Phase 35. S3 profiles restrict object listing, metadata, UTF-8 reads and opt-in writes by bucket and prefix. Signed local SDK fixture, workspace typechecks and node, web and trigger suites passed.

## Kafka Trigger · 2027-01-01

Phase 34. Partition checkpoints advance with run admission and drive consumer seeks without automatic broker commits. Live Kafka baseline, repeated reads, corrupt cursor and catch-up checks passed along with workspace typechecks and web, node and trigger tests.

## Kafka actions · 2027-01-01

Phase 33. Approved Kafka profiles support keyed JSON publishing and partition offset inspection with broker acknowledgments. Disposable broker publish and offset test passed.

## RabbitMQ Trigger · 2027-01-01

Phase 32. Dedicated queue sources acknowledge messages after the PostgreSQL admission transaction. The broker test verified rollback redelivery, stable IDs and successful acknowledgement. All workspace typechecks passed.

## RabbitMQ actions · 2027-01-01

Phase 31. Approved AMQP profiles support queue inspection and confirmed JSON publication via the new scoped connector capability. A disposable RabbitMQ broker passed routing, confirmation and denial checks. Web typecheck and boundary checks passed.

## Redis Trigger · 2027-01-01

Phase 30. The scheduler consumes scoped Redis streams or live Pub/Sub messages through encrypted credentials. Stream trimming pauses unsafe checkpoints. Four Chrome tests passed for MongoDB and Redis with real queue workers. The adapter fixture covered both event modes. Boundaries passed after exposing shared JSON types through contracts.

## Redis actions · 2027-01-01

Phase 29. Redis v1 uses approved external profiles, scoped ACL credentials and leased execution for 25 actions. All 35 typechecks, 273 web tests, 9 migration and integration cases, the isolated adapter suite and a queue-backed Chrome lookup passed.

## MongoDB Trigger · 2027-01-01

Phase 28 added [MongoDB Trigger](MONGODB_TRIGGER.md) for inserts, updates, replacements and deletes. The scheduler resumes bounded sessions using a source-bound BSON checkpoint. PostgreSQL commits deduplicated admissions and checkpoints together. Lost history pauses the subscription. Tests exercise concurrency, rollback, checkpoint replay, pagination, credential revocation, downgrade protection and a queue-backed browser run from the starter template.

## MongoDB actions · 2027-01-01

Phase 27 added [MongoDB actions](MONGODB.md), an encrypted credential kind, approved direct targets, pooled connections, metadata discovery, filtered reads, guarded mutations and bounded aggregation. The builder supports mapped filters, expressions, fixed JSON, recorded previews and the MongoDB order lookup starter. API and leased processor tests cover writes, revoked credentials, BSON conversion and migration rollback.

## MySQL Trigger · 2027-01-01

Phase 26 added [MySQL Trigger](MYSQL_TRIGGER.md), shared database polling, metadata validation, precise key and timestamp cursors, scheduler registration, version-pinned activation, monitoring and the Watch MySQL orders template. Isolated MySQL 8.4 tests cover multi-page scans, duplicate suppression, source failures, recovery and revocation.

## MySQL actions · 2027-01-01

Phase 25 introduced the server-only database adapter package and [MySQL actions](MYSQL.md) with encrypted credentials, metadata discovery, structured reads and writes, restricted prepared SELECTs, expressions, field mapping, the builder SQL editor and a starter workflow. PostgreSQL actions and polling use the extracted adapter. The integration suite covers API requests and worker execution against MySQL 8.4.

## PostgreSQL Trigger · 2027-01-01

Phase 24 added [PostgreSQL Trigger](POSTGRES_TRIGGER.md), read-only polling, version-pinned activation, durable cursors, recovery, deduplication and the Watch PostgreSQL orders template. Chrome verified discovery, activation and worker execution with a disposable table. See the guide for polling limitations.

## PostgreSQL actions · 2026-12-31

Phase 23 added [approved external databases](POSTGRES.md), encrypted credentials, pooled sessions, catalog discovery, five structured operations, parameterized SELECT, worker execution, field mapping, SQL editing, recorded previews and an order lookup template. The isolated fixture covers all six operations and migration rollback. Live TLS verification remains open.

## Shared Google credentials · 2026-12-31

Phase 22 added [combined consent and additive reconnects](GOOGLE_ACTIONS.md), exact scope checks during renewal, and a unified service picker. The same credential can run both Gmail and Sheets actions. Existing single-service grants remain valid.

## Google Sheets · 2026-12-31

Phase 21 added [Google Sheets](GOOGLE_ACTIONS.md) with read, append and update, scoped OAuth, bounded A1 ranges, literal writes and worker tests. Live spreadsheet access remains unverified.

## Gmail · 2026-12-31

Phase 20 added [Gmail Send Email](GOOGLE_ACTIONS.md), service-specific OAuth consent, worker delivery and builder controls. Live delivery remains unverified.

## Google OAuth · 2026-12-31

Phases 19.1–19.10 added [Google account connections](OAUTH.md) with verified identity, offline refresh, identity checks and revocation. Live consent and product-specific scopes remain unverified.

## Credential-aware polling · 2026-12-31

Phases 18.1–18.10 add [GitHub issue polling](GITHUB_TRIGGER.md), bounded catch-up, quota checks, credential revision checks and polling health in the builder. Provider responses are simulated in tests.

## Slack Trigger · 2026-12-31

Phases 17.1–17.10 add [Slack Trigger](SLACK_TRIGGER.md), signed verification, channel filtering, multi-workflow delivery, activation and browser coverage. Live Slack registration remains untested.

## GitHub Trigger · 2026-12-31

Phases 16.1–16.10 add [GitHub Trigger](GITHUB_TRIGGER.md) with repository discovery, nine events, branch and action filters, signed admission, scheduler-managed registration, cleanup and builder health. Live repository registration remains untested.

## Integration triggers · 2026-12-31

PR #49 merged at `b204937`. Phases 15.1–15.10 added [integration triggers](INTEGRATION_TRIGGERS.md) with discovery, durable activation, signed JSON verification, event filtering, atomic admission, polling leases, scheduler recovery and builder controls. The original polling fixture is now complemented by GitHub issue polling.

## Shared integration limits · 2026-12-31

Phases 14.1–14.10 add [shared rate limits](RATE_LIMITS.md) for queue-mode GitHub, Slack and HTTP Request. Redis coordinates atomic admission, and the engine suspends denied nodes before an attempt. Results and History show the next check. The anonymous HTTP lease lookup now uses a parameterized query. Provider responses can establish cooldowns for later operations. The original request keeps its actual result.

## OAuth connections · 2026-12-30

Phases 13.1–13.10 introduced [GitHub and Slack OAuth](OAUTH.md), browser-bound one-use state, server-side exchange, encrypted grants, concurrent refresh protection and same-account reconnect. The Credentials page shows requested and granted scopes. Disconnect erases local access. Provider consent and live token rotation still need an authorized rehearsal.

## GitHub integration · 2026-12-30

PR #46 merged at `e48de6a`. Phases 12.1–12.10 introduce shared response guards, GitHub token credentials, identity and repository discovery, 13 operations, paginated lists, provider errors, cooldowns, builder controls and two templates. [GitHub setup and limits](GITHUB.md) covers permissions, receipts, rollback and tests. Real provider access remains unverified.

## Slack integration · 2026-12-30

PR #45 merged at `b585823`. Phases 11.1–11.10 add [Slack Send Message](SLACK.md), encrypted bot credentials, connection checks, joined channel discovery, redacted failures, bounded read retries, builder and import support, two templates and isolated API, worker and browser tests. Live delivery remains unverified.

## Integration SDK · 2026-12-30

[The SDK](INTEGRATION_SDK.md) covers all ten Phase 10 steps. The package and typed definitions landed in `ea41bfd` and `d896649`. Registry and version resolution followed in `7b963ca` and `fdee860`. Credential scoping and shared HTTP transport landed in `2978ff6` and `4abf25e`. Generated forms, mock execution and the CLI followed in `f277c44`, `2d11b1a` and `54b9352`. Phase 10.10 migrates Limit, Split Out and HTTP Request. [The browser test](../apps/web/e2e/integration-sdk.spec.ts) verifies that a legacy node and a newly pinned node survive an edit, publication and execution on a worker. Other nodes retain their existing adapters.

## Code node · 2026-12-30

[Code](CODE_NODE.md) transforms JSON and item collections using JavaScript. Phases 9.1–9.3 add the private [protocol](../packages/sandbox), QuickJS runner, child process limits and cancellation. Phases 9.4–9.5 add the server handler, fixed errors and three execution modes. Phases 9.6–9.7 add lazy CodeMirror editing, syntax hints and explicit preview with existing input and output inspectors. Phases 9.8–9.9 connect the service to worker leases, tracing, Compose and [end-to-end tests](../apps/web/e2e/code-node.spec.ts). The [sample](examples/code-node.json) runs without credentials. The runner is single-workspace and synchronous. Third-party modules, network access and automatic replay remain disabled.

## Human Approval · 2026-12-30

[Human Approval](HUMAN_APPROVAL.md) suspends a run for a reviewer and routes the original input through Approved, Rejected or Timed out. Open pending requests in Notifications, Execution results or History. PostgreSQL preserves the decision, actor, comment and time across worker recovery. Local decisions use the shared local identity. Production requires a dedicated reviewer token and an existing owner or editor membership. Any authorized reviewer may decide any pending request in this workspace. Per-node assignments and user provisioning remain open.

## Wait for Webhook · 2026-12-30

[Wait for Webhook](WAIT_FOR_WEBHOOK.md) suspends a published run, exposes a one-time URL in Execution results and History, and resumes with the original input and authenticated JSON reply. PostgreSQL stores a receipt or preserves the original deadline across worker recovery. A timeout can fail the run or take a separate branch. Tests cover cancellation, competing requests, lease loss, debugger holds, multiple waits and inactive branches. The address becomes available only when the run reaches this node.

## Execute Sub-workflow

[Pinned child calls](SUB_WORKFLOWS.md) support version selection, publication checks, workspace dependency tracking, durable suspension, result mapping and nested cancellation. The execution inspector links the parent step to the child run. Worker recovery reuses the existing call. Draft previews, automatic call retries and implicit upgrades are disabled.

## orCause marketing pages · 2026-12-29

The [landing page](../apps/web/app/orcause/page.tsx) at `/orcause` uses a graphite and amber theme with system sans-serif copy and Fira Code for data. Run the sample order directly from the hero, scroll through its decisions or go straight to `/orcause#demo`. Small screens and reduced-motion preferences skip the pinned sequence. Change quantity or gift wrap, replay the simulation and inspect sample inputs, outputs and skipped branches in the 17-node graph. Interactive examples cover stock alerts, expense routing and support escalation.

The [feature tour](../apps/web/app/orcause/features/page.tsx) includes mapping, retry delays and a sample timeline. The [integration simulator](../apps/web/app/orcause/integrations/page.tsx) shows webhook input, request mapping and API outcomes. The [developer portal](../apps/web/app/orcause/docs/page.tsx) provides searchable guides. All 14 pages have canonical links and social cards. See the [public site guide](MARKETING.md) for sitemap configuration and opt-in event reporting.

The [template gallery](../apps/web/app/orcause/use-cases/page.tsx) at `/orcause/use-cases` previews the built-in workflows with editable sample values. The [node library](../apps/web/app/orcause/nodes/page.tsx) at `/orcause/nodes` supports search, category filters, configuration details and links to related templates. Changes stay local to the page. Opening a template uses the original sample defaults.

## Workspace interface follow-up · 2026-12-29

The execution center only shows bulk checkboxes for failed or active runs. The selection header disappears when no eligible run is loaded. Execution details and the expression studio animate before unmounting. The studio has a compact editor with separate Fields and Functions tools. The inline expression grows with its content up to a scrollable limit.

[Shared tab controls](../packages/ui/src/components/ui/tabs.tsx) follow the Workflow collections underline. Only the final workflow output format in the builder keeps the segmented treatment. Settings has a vertical selection indicator. Library organization and template collections use the same filter buttons. The two analytics ranking tables have independent scrolling and sticky headings.

## Execution and builder refinements · 2026-12-29

The [execution drawer](../apps/web/features/executions/ExecutionDetails.tsx) keeps one run header and offers separate Details, Timeline and Replay tabs. Replay loads the version graph only for a finished run with recorded steps when opened. Details keeps its selected step and data format across tab switches. Narrow drawers stack input and output. Analytics pairs node performance with a scrollable rankings list on wide screens.

The builder uses a dropdown for value mode. Older configurations without a mode still show Fixed. The inline expression field groups reference, mapping and expansion actions with the editor and moves help under Preview tips. Palette sections animate open and closed. The navigator, result views and data formats opt into shared tab motion with reduced-motion support. Format tabs scroll horizontally without a visible scrollbar.

## Phase 65 · Workspace settings · 2026-12-29

Settings has eight linked categories with desktop navigation and a mobile selector. Browser preferences control editor density, server autosave, execution history and refresh, time zone, theme, command shortcuts, notifications and search history. Settings synchronize across open tabs. Data management exports and validates a preferences-only JSON file, supports selective cleanup and preserves recovery drafts. Access mode is read-only. Resource search uses GET so read-only production access works without granting writes.

## Phase 64 · Global command search · 2026-12-28

The palette supports fuzzy matching, scoped resource prefixes, > for actions, contextual builder commands, selected metadata history and direct resource links. The server limits results and excludes payloads and secrets. Browser tests passed for node search, focus mode and persistent shell navigation. The production build, web and API type checks, 243 web tests, scoped SQL integration and 28 workspace boundary checks passed.

## Phase 63 · Workflow organization · 2026-12-28

Organize library opens nested folder drop targets, selection tools, tag management, saved filter views and a restorable archive. Paths and tags live on each workflow. Empty paths disappear from the tree. Saved views, filter choices and sort order are browser-local. Revision-checked batches commit atomically. Archive blocks active workflows and keeps versions intact. Library and retry integration checks, API and web type checks, 242 web tests and the isolated Chrome library and motion checks passed.

## Phase 62 · Template marketplace · 2026-12-28

Built-ins and saved workspace templates share category and node search, favorites and recent installs. Template summaries include distinct node kinds. Linked previews use read-only React Flow, and setup reuses the validated import form and approved credential mapping to create an unpublished copy. Use Save as template from a workflow menu to share. The production build, 241 web tests, publication integration test and two isolated Chrome tests (including worker notifications) passed.

## Phase 61 · Notification center · 2026-12-28

The header drawer and full inbox share paged, date and severity grouped notifications for completed runs, debugger holds, missing references and credential rotation reminders. Migration 1797620000000 stores workspace receipts. Previous browser-only read marks do not migrate. Badge preferences are browser-local. PostgreSQL receipt tests, API and web type checks and 240 web tests passed.

## Phase 60 · Dependency explorer · 2026-12-28

[Dependencies](../apps/web/features/dependencies/Dependencies.tsx) offers a React Flow graph with six bindings per page and an accessible list. Impact follows credential and error workflow references across all pages with cycle protection. Broken and active bindings are marked. Links target the latest node in its editor or show a reference in the historical snapshot.

## Phase 59 · Credential management · 2026-12-28

[Credentials](../apps/web/features/credentials/CredentialManager.tsx) filters metadata by name, ID, kind and status. Creation and replacement use drawers. Revocation lists affected versions and nodes and requires acknowledgement when references exist or lookup fails. A 90-day reminder is based on update age. The supported credential types have no provider expiration metadata. Approved GET checks still create a real published workflow and worker run.

## Phase 58 · Node performance · 2026-12-28

[Analytics](../apps/web/features/analytics/NodePerformance.tsx) shows daily finished attempts, failure and retry rates, distinct runs and duration percentiles by type. The top ten individual nodes are ranked by P95 or failed attempts. Drill-down matches the same node and attempt filters within the queue date range.

## Phase 57 · Execution views and bulk actions · 2026-12-28

[Executions](../apps/web/features/executions/Executions.tsx) supports saved browser views, column selection, shareable filter and run URLs, literal server search and a virtualized table with scroll anchoring. Select loaded failed or active runs to review retries or cancellations. Each request uses the existing single-run endpoint and reports unconfirmed results separately. Keep the tab open until completion.

## Motion across pages · 2026-12-28

- All ten workspace routes share a [content transition and navigation indicator](FRONTEND_ARCHITECTURE.md#workspace-navigation). The builder fades in without moving the canvas.
- Feedback follows library, execution and version selections, analytics comparisons, dependency filters, template and credential disclosures, notification changes, preferences and design system categories. Keyboard navigation and reduced motion have browser coverage.

## Persistent workspace navigation · 2026-12-28

- The [workspace layout](FRONTEND_ARCHITECTURE.md#workspace-navigation) keeps the sidebar and header mounted across all ten workspace routes. Loading and page errors stay within the content area. The builder stays full-screen.
- Command navigation and duration point links use client-side workspace navigation. The sidebar remains interactive while a page waits for its data.

## Phase 56 · Analytics drill-down and comparison · 2026-12-28

- [Analytics](../apps/web/features/analytics/Analytics.tsx) keeps the selected UTC dates, tab and comparison in the URL. Click a daily stack segment, duration point, outcome slice or workflow count to open matching executions. The daily table and outcome links support keyboard navigation. Workflow names still open the builder.
- [Comparison](../apps/web/features/analytics/PeriodComparison.tsx) fetches the preceding, equally long calendar window only when enabled. A dashed line aligns the two windows by day. Success rate changes use percentage points. A zero base with new runs shows “New”, and missing duration samples stay empty. Node trends compare finished attempts by node kind.
- Drill-down uses inclusive UTC start and end dates. The API receives an exclusive next midnight. `finished` includes all terminal outcomes that contribute to the duration mean. Clearing filters restores the local date field.

## Phase 55 · Execution Center · 2026-12-28

- [Execution table](../apps/web/features/executions/RunTable.tsx) has server-side sorting and filters, an optional five-second refresh, mobile rows, linked workflows and same-workflow comparison. Summary counts and average cover the loaded pages.
- The resizable details drawer keeps playback, retry, rerun and cancellation. The [timeline](../apps/web/features/executions/RunTimeline.tsx) positions attempts relative to queue time and identifies skipped, pending and reused work. Live detail updates are independent of feed polling.

## Analytics · 2026-12-28

- [Run activity](../apps/web/features/analytics/RunCharts.tsx) shows daily stacked outcomes, average queue-to-finish times and an exact daily table. The outcome ring uses all queued runs in the selected range as its denominator. Active includes queued, running and waiting runs.
- Presets cover 7, 30 and 90 UTC days including today. Custom dates include both endpoints, up to 93 days. Idle days have zero runs and no duration sample. Workflow rankings link back to the builder. Node rankings use mean finished attempt duration.
- Recharts and its React peer dependency are scoped to the web workspace. Analytics uses existing aggregates without requesting node payloads.

## Workspace and Home · 2026-12-28

- The [workspace shell](../apps/web/components/layout/WorkspaceShell.tsx) groups navigation, remembers the compact sidebar in this browser and includes the component gallery. Page titles, headers and filter spacing share the same conventions.
- [Workflows](../apps/web/features/workflows/WorkflowLibrary.tsx) exposes All, Favorites and Recent separately from folder and tag filters. Favorites follow workspace organization. Recent uses the last 12 matching workflows opened from the library in this browser. Grid and list share actions, with version history and copy link under More actions.
- The first workflow screen and built-in templates show diagrams from the actual examples. Saved previews still use the batched topology endpoint. Analytics groups run outcomes, while notifications and dependencies use bordered rows.

## Editor refinement · Phases 48–54 · 2026-12-27

- 48 (`6029143`) keeps test controls in the [expanded editor](../apps/web/features/workflow-builder/inspector/NodeEditor.tsx) header. Switch emitted ports without rendering every output viewer at once. Inspect recorded input or edit the sample separately.
- 49 (`1f9cf53`) samples array windows, indicates optional and mixed fields, remembers independent searches and pages, and accepts field drops on Add row. See [mapping limits](../packages/data-mapping/README.md).
- 50 (`d133cff`) adds a Timeline tab to execution results. Scrubbing and playback project a prefix of the recorded attempts on the matching canvas. Longest highlights the largest positive attempt duration. No worker request is made to replay.
- 51 (`f08b64d`) adds visual feedback during connection, insertion, duplication and removal. Auto-layout projects intermediate positions without adding them to editor history.
- 52 (`b22ee79`) adds a remembered grid view with batched topology previews, copy link, trigger filtering and folder/tag search.
- 53 (`a3ea096`) moves Motion configuration to the web root. Shared timings drive workspace transitions and the Motion preview in the design system.
- 54 improves compact tab accessibility, touch targets, field announcements, mapping lookup and graph rendering. Browser coverage includes a 40-node draft, keyboard navigation and emulated touch. Physical devices and assistive technology still need manual verification.

## Data mapping and expression tools · Phases 46–47 · 2026-12-27

- 46 (`bbe15fa`, `f223479`, `ea8f13a`) adds [typed data mapping](../packages/data-mapping/README.md) to Set field, HTTP Request bodies and Respond to Webhook. Click or drag sample and upstream fields, auto-match existing destinations, project each array item and preview changes. Applying updates one value. The worker evaluates the stored plan with live inputs.
- 47 (`e98f355`, `0b693a5`) adds [expression defaults and authoring tools](../packages/expressions/README.md#defaults-and-authoring-tools). The shared parser supplies ranges for diagnostics, reference inspection, formatting and safe upstream ID remapping. The expanded editor supports searchable built-in snippets, favorites, function completions and independent sample comparisons.
- Limits include bounded discovery in array mode, no general-purpose code, and no output snapshots in the independent comparison inputs. Preview samples are illustrative. Actual data can differ and downstream nodes still enforce their own constraints.

## Builder interactions · Phases 43–45 · 2026-12-27

- 43 (`1b5963a`) remembers node panel widths. Within the expanded editor, use Find parameter to jump across tabs and open collapsed sections. Use the book icon for port and operation documentation and Alt+Left or Alt+Right to switch nodes in draft order. Changed schema fields show a dot against the last acknowledged configuration and offer a default reset where defined.
- 44 (`df4e270`) adds keyboard and pointer connection search, compatible target highlighting, magnetic drops, simple forward detours and source output inspection. Select a wire for endpoint actions or Ctrl/Cmd-select several to disconnect them together.
- 45 (`bed3aeb`) adds quick-add on open outputs, replacement with a removal count, cursor zoom, Space panning, edge auto-pan, equal spacing guides, persistent compact canvas preferences and resizable nested frames.

## Workflow authoring · Phases 38–42 · 2026-12-26 to 2026-12-27

- 38 (`7fd283c`) added shared selection, multi-field, number, date, secret, JSON and row editors. The design system gallery includes the new controls.
- 39 (`d9a8e5a`) added the activity rail, focus and fullscreen commands, layout reset and workflow navigation. Escape restores the prior panel layout.
- 40 (`e109392`) added monochrome symbols and distinct geometry for 27 node kinds, item counts, recorded attempt timings and one-preview transformation bypass.
- 41 (`801fc15`) added compatible node choices from loose connections, selected-edge rerouting, route labels and atomic undo.
- 42 adds [node forms](../packages/node-forms/README.md), typed editor adapters, Parameters and Settings in the expanded editor, UTC entry for Wait and validated response header rows.

## Global design system · Phase 37 · 2026-12-26

The initial Glacier and Midnight themes in `17cdbe3` were followed by Lexisync Light and Lexisync Dark with self-hosted Fira Code and semantic expression colors. The [shared UI package](../packages/ui/README.md) owns tokens, control styling, workflow mark, headers, toolbars, search, pagination, status badges and resource feedback. The workflow library pages filtered results in groups of 12. Executions and notifications retain cursor pagination. The showcase includes 58 examples and a token explorer.

## Frontend architecture · Phase 36.5 · 2026-12-26

- Audited dependencies (0eeefe1), separated route entry points from screens (f857414) and split the builder by responsibility (edc8250).
- Separated server actions, query resources and editor stores (9610816). Extracted the data viewer (83463c4) and expression editor (ef78bc0).
- Consolidated page headers and design tokens (1c23188). Added import rules and browser coverage for mapping, discarding and applying expression edits (bc5dbc2).

See [frontend ownership](FRONTEND_ARCHITECTURE.md) for current paths.

## Workspace phases 27–36 · 2026-12-26

| Phase | Revision | Implemented scope                                                                                                                                                         |
| ----- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 27    | 7d274a6  | Reusable data inspector with item navigation, path and value search, virtual fields, raw view, copy actions and input/output differences                                  |
| 28    | f505730  | Drag or insert nested sample, recorded input and upstream output references in expression fields                                                                          |
| 29    | 446d217  | Shared scalar breakpoint condition, durable terminal failure holds, canvas follow, multiple watches and variable-speed playback. Legacy migration test updated in e5aa4c9 |
| 30    | 8af4ee3  | Named input and output fixtures, pin indicators, clearing all pins and HTTP worker run confirmation                                                                       |
| 31    | 9d3fb03  | Problems grouped by node, navigation, reachability and credential warnings, publication review                                                                            |
| 32    | 2cfc71a  | Search, minimap, local bookmarks, collapsible groups, neighbor focus, partial selection, right-angle routing and fullscreen                                               |
| 33    | 3c2679f  | Node property metadata and reusable renderer with visibility rules, expressions, numeric fields and custom editor slots                                                   |
| 34    | 07d95f1  | Workspace dependency view with latest and active workflow references, broken bindings and impact filters                                                                  |
| 35    | 01314fc  | Run notifications with execution inspection, rotation reminders, broken references and browser-local read status                                                          |
| 36    | a506d35  | Deferred field filtering, focused store subscriptions, accessible controls, settings hydration fix, isolated Chromium tests and CI wiring                                 |

## Workspace phases 19–26 · 2026-12-23

| Phase | Revision | Implemented scope                                                                                                                                        |
| ----- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 19    | 1c0676a  | Canvas breakpoints, durable Step over and Continue, paused attempts and expression watch                                                                 |
| 20    | 259595b  | Activation sheet, schedule preview, trigger endpoints and recent accepted deliveries                                                                     |
| 21    | 71c83a9  | Credential search, usage, revocation warnings, rotation reminders and explicit worker GET checks                                                         |
| 22    | edc6661  | Native analytics for UTC ranges, outcomes, duration, workflows and node types                                                                            |
| 23    | d01e7f7  | Expanded CodeMirror expression editor, mapping, live preview and upper, lower, trim and length functions                                                 |
| 24    | 73339cc  | Workspace template snapshots, search, configuration and credential replacement                                                                           |
| 25    | 29ada93  | Browser preferences for theme, timestamps, autosave, shortcuts, history window and notifications                                                         |
| 26    | 94f7eae  | Virtual history above 60 rows, viewport rendering above 24 nodes, responsive fixes, skip link, loading and error states and isolated Playwright coverage |

## Workspace phases 12–18 · 2026-12-22

- **12 · Execution comparison** — In Executions choose Compare on two completed runs of the same workflow. Inspect both recorded graphs and changes between publications. Nodes match by ID. Paths, inputs, errors, output attempts and retry counts are compared. Timing alone does not mark data changed. Each node lists at most 50 changed paths, with full recorded JSON alongside.
- **13 · Transfer** — Export JSON from the library row menu. Import workflow/v1 files up to 900,000 bytes as new unpublished drafts. Credential bindings become placeholders. Choose compatible active credentials and reconnect Error Trigger sources. Configuration literals, notes and sample data remain in exports. Review before sharing.
- **14 · Templates** — /templates offers project cost, order routing and fulfillment. Test a sample via rollback preview or create an independent draft.
- **15 · Organization** — Folder, tags and favorite use [shared organization](database/README.md). Old browser preferences are a fallback until the first organization write. Recently opened stays local.
- **16 · Debugging** — [Durable holds](DECISIONS.md) apply to real published runs from the workflow menu. Continue in Results, History or Executions. For a partial preview, pin a default output, choose pinned data and its source in a downstream node editor, then Test through node. Only single-input paths with preview-safe handlers are supported.
- **17 · Autosave** — Save once, then enable server autosave in the workflow menu per open editor. After 1.6 seconds of inactivity it submits saveable edits with a revision check. Writes pause during active runs. A failed save stops autosave and leaves edits available for Save as new draft. No automatic merging or publishing. Tab recovery is separate.
- **18 · Commands** — Ctrl+K or Cmd+K opens search in the workspace and builder. Search workflows and destinations, focus or add nodes, open execution views, save or configure a debug run.

## Workspace phases 8–11 · 2026-12-22

- **Workflow management** — [shared navigation](../apps/web/components/layout/WorkspaceShell.tsx), searchable list and grid, draft and active trigger versions, revision-checked rename, duplication as an unpublished draft and browser-local organization.
- **Execution center** — [/executions](../apps/web/features/executions/Executions.tsx) polls every five seconds, filters by workflow, status and local date, and shows statistics for loaded rows. Inspect runs and use existing cancel, retry and rerun flows.
- **Debugging** — [playback](../apps/web/features/executions/Playback.tsx) follows recorded attempts in start order on the published graph. Navigate attempts and failures and inspect data without running handlers.
- **Lifecycle** — [version comparison](../apps/web/features/versions/version-diff.ts) identifies changed fields without printing configuration values. Review publication against the last published version. Opt into tab recovery from the builder workflow menu. Recovered edits enter undo history.
- **Editor baseline** — `c1e8246` adds preview through a selected node for supported manual-trigger paths, plus isolated node output pinning.

## Node editor, library and versions · 2026-12-22

Double-click a node or expand the inspector to open [Input, Parameters and Output](../apps/web/features/workflow-builder/inspector/NodeEditor.tsx). Desktop panels resize and compact screens use tabs. Edits update the same draft. Inspect samples, upstream outputs and recorded ports in Schema, Table or JSON. Choose a test or use a history run for previews. Map fields into expressions and pin output in editor memory. Isolated tests use the [local node allowlist](../apps/web/features/workflow-builder/inspector/node-test.ts) and the existing rollback preview. Full workflow context and external actions remain outside isolated tests.

The [library](../apps/web/features/workflows/WorkflowLibrary.tsx) searches saved workflows and links to the local draft, new workflow, starter, credentials and version history. Versions lists the current draft and publications. Restore as draft copies a published graph and annotations with confirmation and a revision check. History tracks publications and one mutable draft. Individual draft saves have no separate snapshots.

## Canvas interactions · 2026-12-22

Canvas controls group editing actions and offer 25–200% zoom presets, selection focus and workflow fit. Canvas menus share the palette categories and show the endpoints of the connection being edited. The connection preview distinguishes pending, valid and invalid targets. The multi-selection toolbar shows a count, focus and clear actions. Escape clears selected nodes and edges without editing the draft or adding undo history.

## Execution panel · 2026-12-22

Results (`66ce9c3`) and History (`702100b`) share compact status indicators and explicit JSON copy controls. Logs (`9722366`) filter the loaded entries by severity and text, including fallback history events. Traces (`f12d7cf`) align span start and end offsets and highlight failures. Metrics shows the queue and execution portions of elapsed time separately from per-node durations. Sorting by label or attempt count preserves the scale relative to the longest node.

## Node inspector · 2026-12-28

The docked inspector and drawer keep the editable name, validation, tabs and node navigation visible while fields scroll. Selecting a different node opens Parameters. Webhook and Error Trigger toolbar shortcuts open Settings directly. Search jumps to controls across Parameters and Settings. Settings contains node details, eligible debug breakpoints, error handling, trigger controls and deletion. Breakpoints share the canvas and debugger's session state. They do not change a saved workflow.

Use Links to follow incoming and outgoing connections. Each route displays the named output and input where available, including dynamic Switch branches and Join sides. Previous and next follow editor order, like the expanded editor. The footer picker shares the canvas search by name, type and ID. Motion animates the selected tab, content and node position indicator and respects reduced motion.

## Builder toolbar and node palette · 2026-12-22

The responsive toolbar groups panel controls and keeps the run and cancel button stable. Search matches names, descriptions and categories even when sections are collapsed. The palette stores only favorite node kinds and up to three distinct recent additions under `workflow:palette:v1` in local storage. Favorites take precedence over recent rows. Failed insertions and undo or redo leave recents unchanged.

## Respond to Webhook · 2026-12-21

[Respond to Webhook](WEBHOOK_TRIGGER.md#respond-to-webhook) returns fixed or expression-based JSON, a validated status and restricted headers. A live worker check verified two matching responses for one execution.

## Error Trigger · 2026-12-21

[Error Trigger](ERROR_TRIGGER.md) adds explicit activation, atomic handler admission, unique failed-run lineage, restart-safe dispatch and recursion prevention. A real worker and scheduler completed a queued handler after a worker restart on temporary services.

## Error handling · 2026-12-21

[Stop and Error, node failure routing and bounded retries](../packages/errors/README.md) are implemented on `workflow-error-handling`. The worker reuses persisted waits for retry backoff. External requests support error routing only. The initial milestone was committed as `60be4bf`.

## Durable Wait · 2026-12-21

[Wait](WAIT.md) suspends published executions for a duration or until an absolute deadline. The scheduler or local runner resumes the same run from saved outputs. The builder shows the active Wait, deadline and cancellation controls. A live worker restart with disposable services verified recovery after the deadline.

## Transformation nodes · 2026-12-21

[Group By, Flatten, Date & Time and Text](TRANSFORMATIONS.md) share validation and local transformations between the inspector and executor. Collection transformations report input and output counts. No new services or migrations.

## Join and named input ports · 2026-12-21

[Join](JOIN.md) supports inner, left, right, full outer and left anti joins. Named ports survive draft, copy, insertion, save, preview and leased execution. The inspector supports per-side fields, conflict handling, row limits and sample or recorded previews. History reports pair and unmatched counts. No migration.

## Append Collections · 2026-12-21

[Append Collections](../packages/items/README.md#try-append-collections) accepts multiple incoming wires, keeps duplicates and shows branch order, sample or recorded output and execution counts. The builder previews shared upstream collection nodes once per evaluation. No schema change.

## Loop Over Items · 2026-12-21

[Loop Over Items](LOOP_OVER_ITEMS.md) supports ordered local steps, live preview, sequential batches, durable worker recovery and History progress. A single combined result flows downstream. Per-item subgraphs remain open.

## Aggregate · 2026-12-21

[Aggregate](../packages/items/README.md#try-aggregate) computes up to eight named metrics, optionally grouped by a scalar field. The builder supports live previews and History counts. The [integration test](../tests/integration/aggregate.test.ts) covers grouping, downstream sorting, publication and leased execution.

## Remove Duplicates · 2026-12-21

[Remove Duplicates](../packages/items/README.md#try-remove-duplicates) supports whole items and composite fields, first or last selection, kept and removed previews and History counts. The [integration test](../tests/integration/remove-duplicates.test.ts) exercises validation, publication and leased execution.

## Limit · 2026-12-21

[Limit](../packages/items/README.md#try-limit) keeps first or last items with live previews, validation, worker execution and counts in History. The [integration test](../tests/integration/limit.test.ts) checks sorted input, empty output and a published run.

## Sort and collection ordering · 2026-12-21

[Sort](../packages/items/README.md#try-sort) supports stable multi-field ordering, item references, four data types, null placement, field priority controls and a before-and-after preview. The [integration test](../tests/integration/sort.test.ts) verifies publication, leased execution, downstream filtering and History.

## Filter and shared comparisons · 2026-12-21

[Filter](../packages/conditions/README.md) supports nested fields, item and source index references, AND/OR conditions, typed comparisons, preview samples and History counts. Condition and Switch share scalar comparison logic. The [integration test](../tests/integration/filter.test.ts) covers publication and leased execution.

## Split Out and collection processing · 2026-12-21

[Items](../packages/items/README.md) defines ordered, bounded collections. Split Out supports field and expression inputs, a live preview, published execution and inspection in History. Downstream nodes receive a single collection. Per-item execution remains open.

## Switch and dynamic outputs · 2026-12-21

[Switch](SWITCH.md) supports configurable outputs, typed comparisons, live previews, first or all matches and fallback. The [editor tests](../apps/web/tests/switch.test.mjs) cover connection identity, undo and layout. [Integration tests](../tests/integration/switch.test.ts) cover validation, preview, persistence, leased execution and history.

## Schedule Trigger · 2026-12-21

[Schedule Trigger](SCHEDULE_TRIGGER.md) supports presets, custom cron, time zones, previews, explicit activation, one-off runs and execution history. The [integration test](../tests/integration/schedules.test.ts) covers version pinning, concurrent polling, overdue runs, dispatch recovery, rerun and deactivation.

## Webhook Trigger · 2026-12-21

[Webhook Trigger](../packages/triggers/README.md) accepts authenticated GET and POST events. The builder can switch trigger type, capture a sample, use it for expression previews and activate or deactivate a pinned published version. PostgreSQL deduplicates deliveries before submission to BullMQ. [Integration tests](../tests/integration/webhooks.test.ts) cover production permissions, duplicate races, delivery failure, version switching, credential revocation, history and rerun.

## HTTP Request · 2026-12-21

The [HTTP Request node](../packages/nodes/readme.md#http-request) supports operator-approved destinations, bound API keys and bearer tokens, fixed and expression JSON bodies, and status or optional JSON output. [Integration coverage](../tests/integration/http-request.test.ts) exercises publication, a real loopback POST via the leased worker processor, removed approval and revocation. No schema change.

## Workspace credentials · 2026-12-20

The [credentials page](../apps/web/app/%28workspace%29/credentials/page.tsx) manages API keys and bearer tokens through [metadata-only responses](../apps/api/README.md#credentials). The [vault](../packages/credentials/README.md) provides encrypted storage, revision checks, irreversible revocation, key rotation and a worker resolver. [Integration tests](../tests/integration/credentials.test.ts) exercise the resolver with a synthetic leased node. HTTP Request is the first consumer.

## Drag-and-drop field mapping · 2026-12-20

[Map fields](../packages/expression-editor/src/FieldMapper.tsx) browses connected upstream outputs from Test or History. Filter fields, navigate nested objects and array indexes, and drag or activate a field to map it into the expression editor. [Usage and insertion behavior](../packages/expressions/README.md#map-fields-from-previous-outputs).

## Expression field autocomplete · 2026-12-20

The [expression editor](../apps/web/features/workflow-builder/expressions/ExpressionField.tsx) suggests field names and types from sample input or recorded data. Keyboard and pointer selection preserve adjacent template text. Nested objects, array indexes and representable quoted keys use the shared path evaluator. See [controls and examples](../packages/expressions/README.md#field-autocomplete).

## Live expression previews · 2026-12-20

The [inspector](../apps/web/features/workflow-builder/expressions/ExpressionPreview.tsx) shows typed values and errors as expressions or sample JSON change. Test captures routed outputs. History can pin one completed run for the workspace. Override current input independently of the recorded outputs and execution ID. See the [preview guide](../packages/expressions/README.md#live-preview).

## Expression editing · 2026-12-20

The [inspector](../apps/web/features/workflow-builder/expressions/ExpressionField.tsx) offers current input, execution ID and connected ancestors for Set field, Math and Condition in Expression mode. Insertion preserves surrounding text and positions the caret for a field path. The shared parser now accepts closing braces in quoted keys. [Integration coverage](../tests/integration/expressions.test.ts) verifies preview, reopen, worker processing, rerun with changed input, checkpoint retry and legacy fixed values.

## Sticky notes and groups · 2026-12-20

Use the toolbar to add a note in free space or right-click the canvas to place one. Drag the grip, resize from the corner, edit inline or cycle through five colors. Select two or more nodes and choose Group. To nest frames, select the entire child group and at least one other node. Drag the lower corner or focus it and use arrow keys to resize. Double-click to fit. The frame follows its members through edits and auto-layout. Drag the frame grip to move members together. Ungroup preserves the nodes and edges. Annotations support undo, redo, fit, local drafts and server versions.

## Workflow auto-layout · 2026-12-20

The toolbar, canvas context menu and Shift+A organize the whole draft from left to right. The builder places disconnected groups separately and collects individual nodes in a grid. Repeating layout on an unchanged graph adds no undo step. [Tests](../apps/web/tests/auto-layout.test.mjs) cover the starter, uneven paths, merge inputs, invalid graphs, disconnected components, the node limit, shortcuts and undo.

## Alignment and distribution · 2026-12-20

The magnet toggles snapping to other nodes. Hold Alt to bypass it during a drag. Dashed guides mark alignment during canvas and palette drags. Arrange two or more selected nodes in a row or column from the selection toolbar or context menu. Distribute three or more horizontally or vertically to equalize gaps while retaining the other axis. Outer positions stay fixed when the span fits the selected nodes. Otherwise the layout expands from the first node to avoid overlap. [Regression tests](../apps/web/tests/alignment.test.mjs) cover geometry, zoom, undo and transient state.

## Palette drag and drop · 2026-12-20

Drag a palette item to empty canvas or onto a connection. The drag preview identifies the action and highlights the wire. Drop a Condition to choose which output continues the route. Escape cancels the drag. Click and keyboard activation still add a node. [Tests](../apps/web/tests/palette-drop.test.mjs) cover pointer gestures, release coordinates, overlapping connections, cancellation, port choices, capacity and undo.

## Context menus and edge insertion · 2026-12-20

Right-click empty canvas to add or paste nodes at the pointer, undo, redo, select all or fit the graph. Right-click nodes and selections for editing and clipboard actions. Right-click a connection to delete it or insert a node. The plus button on hovered or selected edges opens the same menu. [Tests](../apps/web/tests/edge-insertion.test.mjs) cover insertion, port selection, merge order, capacity checks, history, deletion and paste positioning.

## Multi-node editing · 2026-12-20

Ctrl/Cmd-click toggles individual nodes, Shift-drag draws a selection box and Ctrl/Cmd+A selects all nodes. Drag a selection to move it together. The selection toolbar provides copy, duplicate and delete. The clipboard keeps internal connections and branch ports, remaps internal expression references, and preserves relative positions. Each group edit is one undo step. [Tests](../apps/web/tests/multi-selection.test.mjs) cover selection, drag history, wiring, cut, paste and insertion limits.

## Live graph validation · 2026-12-20

The builder checks proposed connections, marks invalid nodes and edges, and lists issues with navigation to the inspector. Validation follows edits, undo and redo. Test, Publish and Run require a valid graph. Incomplete drafts can still be saved when structurally sound. [Regression tests](../apps/web/tests/validation.test.mjs) cover both starters, wiring rules, expressions, history, limits and rendered feedback.

## Editor shortcuts · 2026-12-20

The canvas toolbar exposes undo, redo and a keyboard menu. Use Ctrl or Cmd with Z, Shift+Z, C, X, V, D or S for undo, redo, copy, cut, paste, duplicate or save. Ctrl+Y also redoes. Delete and Backspace remove the selection. The editor keeps up to 80 changes and one clipboard per open workflow. Pasted nodes have fresh IDs. Undo restores deleted connections. Text fields retain native editing shortcuts.

## Canvas interactions · 2026-12-20

Solid node cards retain the 204 × 88 layout. Hover or keyboard focus reveals edit, duplicate, focus and delete controls. Duplication copies configuration into a disconnected node and respects the single-trigger constraint. Running nodes pulse and emitted routes carry a moving signal. Completed routes settle to their outcome color and unused routes stay dashed. Reduced motion keeps the static indicators. [Canvas tests](../apps/web/tests/canvas.test.mjs) exercise branch selection, toolbar labels and duplication.

## Builder state · 2026-12-20

Zustand now manages the editable graph and shared builder controls. [Store tests](../apps/web/tests/builder-store.test.mjs) cover workspace isolation, draft serialization, layout changes, execution badges, selection and edge cleanup.

## API integration · 2026-12-20

The web workspace uses [generic TanStack Query hooks](development/README.md#calling-workflow-apis-from-react) and a server-side Axios client. Workflow selection, run tracking, history, diagnostics and builder mutations share the provider. [Hook tests](../apps/web/tests/api-hooks.test.mjs) cover deduplication, invalidation and error handling.

## Live node status · 2026-12-20

The builder shows pending, running, succeeded, failed, skipped and cancelled states on nodes. Icons remain visible when zoomed out. [Tests](../apps/web/tests/node-status.test.mjs) cover status mapping and conditional routes. The builder polls active runs more frequently during the first five seconds while visible. Brief running states can fall between samples.

## Shared frontend foundation · 2026-12-18

[The UI workspace](../packages/ui/README.md) at `ff5e1d5` provides 51 shadcn modules. Commit `ddd9834` replaces the previous workflow screens with a Next.js starter. Commit `abcae39` adds a [gallery](../apps/web/features/design-system) for every UI module and StatusBadge. The [builder](../apps/web/features/workflow-builder) uses nested shadcn resizable panels, mobile sheets, a React Flow canvas, six node definitions, local draft storage and temporary execution results. Earlier editor milestones and test counts below are historical.

## Delivered milestones

| History                                                      | Shipped in the repository                                                                                                                                                                                                                    |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `0dc096f`, `b55e252`, `33bb9d5`                              | Bun/Turbo monorepo, Nest and Next applications, PostgreSQL via TypeORM, containers, rootless Podman, CI, Husky and early React Flow editor. Historical prompt designs have been replaced.                                                    |
| `25d315c`, `9e05dd8`, `e5f8f5a`                              | Graph algorithms, typed run/attempt state machines, PostgreSQL transition ledger with atomic writes.                                                                                                                                         |
| `6da2890`, `f62701e`, `8f0119e`, `c06e778`                   | Editable graph execution, standalone engine, bounded parallel scheduling, Redis/BullMQ workers, leased ownership and interrupted-run recovery. The old warning that any worker crash strands a run is outdated for leased executions.        |
| `f2cddb1`, `a8b09cd`, `f5883b3`, `82d1849`, `121da0d`        | Save, publish, dispatch, node-by-node execution inspection, retry from failure, cancel queued/running work and rerun with the same or edited object.                                                                                         |
| `54ff362` (PR #4), including `2383443`, `dbb4c51`, `2a073f1` | App and package boundaries, split API and worker processes, shared TypeScript and test fixtures, API validation and token policy, in-process execution, handler deadlines, PostgreSQL verification and removal of legacy prompt CRUD/import. |
| `661c258`, `96697ec`, `dabc963`, `3da2cea`, `dad8352`        | Structured logging, metrics, traces, Collector and provisioned dashboards. Run history gained native Loki/Tempo views, production Grafana separation and Bun mode switches.                                                                  |
| `7c0cdd4`                                                    | Nest naming cleanup, feature-specific DTOs, query/command helpers, middleware, tests and planning documents. Existing OpenAPI paths and schemas were compared during the refactor.                                                           |
| `9491a6b` merged by `e0f3215` (PR #5)                        | Expressions workspace, editor picker and validation, dynamic Set Field/Math/Condition values, ancestor access during normal and restored execution, fixed-value compatibility, tests and docs.                                               |

## What works today

- **Web.** Root starter page with shared components, a theme switcher, notification preview and production authentication. The builder supports opening saved workflows, revision-checked saves, publishing immutable versions, testing drafts, queuing worker runs, retrying uncertain delivery and viewing the latest result for the loaded version. The history tab pages through worker runs across versions and shows the selected run’s node inputs, outputs, errors and attempt durations. Eligible failures offer a retry from the failed node. History selects the returned run and identifies the parent, restart node and reused outputs. The main toolbar can cancel its tracked worker run even while the canvas is being edited. History can cancel queued and running executions, then refreshes the authoritative status and attempts, including when the worker finishes first. History also starts a full rerun using the selected version’s effective input or a replacement JSON object. The new run links back to its source. The folder menu offers a reusable 17-node [order fulfillment starter](../apps/web/features/workflow-builder/model/order-starter.ts) using all six node types. A dedicated library remains pending.
- **Lifecycle.** Revision-checked saves, distinct draft and published versions, preview rollback, published worker runs and immediate in-process alternative. Ten built-ins cover multi-way routing, schedules, manual input, webhook events, object field updates, numeric transforms, branching, merging, HTTP requests and output. [Node registry](../packages/nodes/src/registry.ts).
- **Execution.** Deterministic input ordering, inactive branches, skip propagation, JSON isolation, per-node attempt records, run status transitions, bounded execution options, duplicate delivery handling, heartbeat and recovery. Graceful worker lifecycle. [Engine guide](../packages/engine/README.md).
- **Inspection.** API endpoints provide paginated run history, node inputs and outputs, attempt times/errors, retry provenance, reruns, cancellation and delivery retry. The builder Logs tab shares run selection with History and displays scoped API and worker events with a saved timeline fallback. Traces shares the same selection and shows expandable Tempo span timelines. Metrics compares run, queue and execution time and ranks nodes by combined attempt duration. Operators can use Grafana.
- **Operations.** Local and production access, read-only token support at the API, request validation, sanitized HTTP errors, DB health, local OpenAPI, rootless Podman and Docker Compose, backups, build and test automation. See [verification](PROJECT_CONTEXT.md#verification-matrix).

## Defects, limitations and open questions

### Code observations to reproduce before changing behavior

- [Run dispatch](../apps/api/src/modules/executions/executions.service.ts) returns `dispatched: true` for a run no longer queued without publishing another job. Treat it as an idempotent acknowledgement. A client must inspect status to know what happened.
- [Run history](../apps/api/src/modules/executions/queries/run-history.query.ts) shows inputs routed by edges. An expression can also read a non-immediate ancestor. That lookup is not recorded as a distinct input dependency. Inspect the source node's saved output if troubleshooting.
- [Scheduling](../packages/engine/src/planning/scheduler.ts) retains completed outputs for ancestor lookup and clones a referenced output on read. The API's graph and input limits are not a general memory budget. Measure larger workflows before lifting limits.

### Known operational limits

- Queue publication and committing the run are separate operations. A lost delivery can leave a queued row. Use Retry delivery on that run. Automatic expired-lease recovery does not address an unleased running row. Inspect [lease diagnostics](database/README.md#worker-leases) before manual intervention.
- Cancellation closes durable state and discards late outputs. It cannot forcibly stop a non-cooperative handler or reverse an external side effect. Preview rollback only affects database work in its transaction.
- Older workflows without the playground flag are excluded from the library. Historical prompt nodes have no current built-in executor. There is no public workflow archive/delete endpoint or general import/export UI.
- A workspace schema exists, but the application has no user sign-up, interactive account sessions, enforced member roles or per-tenant telemetry authorization. Production access still shares one workspace. Browser drafts can survive page reloads and sign-in changes.
- No AI provider or cyclic graph execution is registered. Published versions do not pin executor implementation versions.
- Telemetry is asynchronous, filtered, bounded and expiring. Empty logs or traces can reflect retention or collection timing. Distinguish missing data from store errors. Durable history comes from PostgreSQL.

## Verification evidence

The expression implementation pass reported 94 passing tests including Redis-enabled integration tests, 19 workspace typechecks, boundary checks and production builds. The rebuilt local stack was tested with preview and real worker dispatch. A browser test rejected a function call, inserted stable references, published a four-node graph and switched branches correctly on edited rerun. Earlier production-mode checks rejected anonymous API, web and Grafana access and returned native telemetry without dashboard URLs. These are historical results, not a guarantee about later checkouts.

See [handoff](HANDOFF.md) for verification of the current web app.
