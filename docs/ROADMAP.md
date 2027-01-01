# Development roadmap

## Integration sequence after Phase 41

[OAuth refinement](OAUTH.md) is implemented for GitHub, Slack and Google. The proposed next step is Phase 42, Notion OAuth alongside existing manual credentials. Confirm the workspace identity model and approved page restrictions first. Follow with Notion Trigger (43), Microsoft OAuth (44), additional Google scopes (45), binary data handling (46), Drive actions and triggers (47–48), Gmail Trigger (49) and Sheets Trigger (50). These are proposals.

## Workspace follow-up

See [progress](PROGRESS.md) through Phase 65. Profile very large execution histories under live refresh and verify bulk action recovery after a tab closes. Profile the inbox query, mark-all writes and fuzzy metadata search on long histories. Test folder drag and drop with touch devices and confirm keyboard access with a screen reader. Consider durable empty folders and cross-device saved views. Check very wide objects beyond the 300-field source index, compare array structure across sample windows, and test keyboard and screen reader behavior with long nested paths. Check high-density layouts with dynamic Switch ports and long translated labels. Check touch rerouting on real devices and screen reader announcements for the connection picker. Validate the Linux visual baseline on the hosted CI runner and profile real 40-node workflows on mobile with keyboard and screen readers. Consider nested per-breakpoint conditions and three-way draft merging. Keep worker execution separate from preview fixtures.

## Current node sequence

[Error handling](../packages/errors/README.md), [Error Trigger](ERROR_TRIGGER.md), [Respond to Webhook](WEBHOOK_TRIGGER.md#respond-to-webhook), [Execute Sub-workflow](SUB_WORKFLOWS.md), [Wait for Webhook](WAIT_FOR_WEBHOOK.md), [Human Approval](HUMAN_APPROVAL.md) and [Code](CODE_NODE.md) cover priorities 1–9.

Priority 10 introduced the [Integration SDK](INTEGRATION_SDK.md). Limit, Split Out and HTTP Request are the first three migrations. Priority 11 added [Slack Send Message](SLACK.md). Priority 12 added [GitHub](GITHUB.md). Verify live integrations with approved test accounts. Priority 13 added [OAuth connections](OAUTH.md). Verify live consent and rotation in staging, then evaluate explicit provider-side revocation with shared-installation impact checks. Priority 14 added [shared rate limits](RATE_LIMITS.md). Priority 15 added the [Integration Triggers SDK](INTEGRATION_TRIGGERS.md). Priority 16 added [GitHub Trigger](GITHUB_TRIGGER.md). Priority 17 added [Slack Trigger](SLACK_TRIGGER.md). Priority 18 added [credential-aware polling](GITHUB_TRIGGER.md). Priority 19 added [Google OAuth](OAUTH.md) for verified identity. Priority 20 added [Gmail Send Email](GOOGLE_ACTIONS.md). Priority 21 added [Google Sheets](GOOGLE_ACTIONS.md). Priority 22 added [shared Google connections](GOOGLE_ACTIONS.md). Verify combined consent and renewal on an approved account. Priority 23 added [PostgreSQL actions](POSTGRES.md). Verify TLS and permissions in staging. Priority 24 added [PostgreSQL Trigger](POSTGRES_TRIGGER.md). Verify staging TLS and realistic table sizes. Priority 25 added [MySQL actions](MYSQL.md). Verify TLS, grants and query cost in staging. Phase 26 added [MySQL Trigger](MYSQL_TRIGGER.md). Verify staging TLS and indexed polling under realistic load. Phase 27 added [MongoDB actions](MONGODB.md). Verify staging TLS and grants. Phase 28 added [MongoDB Trigger](MONGODB_TRIGGER.md). Check TLS, oplog retention, invalidation recovery and scheduler lag under sustained load in staging. Keep product scopes opt-in. Define event retention before enabling long-lived high-volume subscriptions. Profile fairness across high-volume accounts before raising worker concurrency.

## 1. Evaluate further expression editing needs

Quoted delimiters, reference insertion, live previews, field autocomplete and mapping from recorded outputs are [implemented](PROGRESS.md).

**Open design question.** A local planning note proposed a sandboxed V8 isolate for backend expressions and asked whether browser evaluation needs a different implementation. The separate Code runner is available only for explicit Code nodes. Expressions still use the restricted parser. First establish use cases the current grammar cannot serve. Compare extending the parser with a separate isolated runtime. Define restricted capabilities, resource limits, cancellation, deterministic inputs, a versioned syntax, auditability and browser/server parity. Require a compatibility suite for existing workflows before changing evaluation. Do not infer safety from the word sandbox. Browser preview can use the existing evaluator on explicit samples or request a server preview.

## 2. Extend external integrations

[Credential management](../packages/credentials/README.md) and [HTTP Request](../packages/nodes/readme.md#http-request) are implemented.

1. **External delivery.** Add provider-specific idempotency support before permitting external retries. Review operator controls and outbound network restrictions before expanding dynamic request settings. Reuse the scoped HTTP client and verify the chosen provider’s response policy with synthetic data.
2. **Versioning.** Keep the current v1 schemas and executors when adding a second shipped version. Test old editor controls, port routing and replay against each pin. Offer explicit migration on a new draft.

## 3. Extend trigger operations

[Webhook activation and delivery](../packages/triggers/README.md) are implemented. Next steps include provider-specific signature verification, ingress rate controls and a retention policy for deduplication records. Keep raw payloads and secrets out of operational telemetry.

[Scheduling](SCHEDULE_TRIGGER.md) is implemented. Consider configurable overlap and missed-run policies, scheduler health monitoring and occurrence retention.

## 4. Identity, access and operations

- Introduce real user sessions and workspace membership enforcement before shared deployments. Coordinate potential `@workflow/auth` and audit functionality with access guards, web proxy, credential resolution, run history and telemetry. Add cross-workspace denial tests and user-scoped browser drafts.
- Evaluate a transactional outbox or safe reconciliation for unconfirmed queued rows. Define run/attempt retention, backup restoration, archive policy and recovery guidance before adding destructive UI operations. Include retention effects on retry checkpoints.
- [Switch](SWITCH.md) is implemented. [Loop Over Items](LOOP_OVER_ITEMS.md) supports local steps. Before supporting per-item subgraphs, define item-level retries, idempotency for external calls and nested execution history. [Join](JOIN.md) and [Append Collections](../packages/items/README.md#try-append-collections) are available. Consider composite join keys if workflows require matching multiple fields. Consider custom branch ordering with copy/paste ID remapping. Loops must not silently relax the DAG invariant.

## 5. Wait follow-up

[Wait](WAIT.md) handles timers and [Wait for Webhook](WAIT_FOR_WEBHOOK.md) accepts a one-time authenticated reply after suspension. Consider a way for an earlier outbound HTTP request to register a callback address. Define early delivery, failed dispatch and expiry behavior before issuing addresses ahead of time.

## 6. Longer-term extensions

Consider binary storage and AI provider abstractions when concrete integrations need them. Reuse the shared node registry and shared contracts. AI agents remain optional nodes. Defer new scale-oriented caching, distributed search and infrastructure changes unless explicitly reprioritized.

For each phase, document the decision and compatibility impact, keep the implementation reviewable, verify it using [the matrix](PROJECT_CONTEXT.md#verification-matrix) and refresh the handoff with the exact point reached. Do not mark a proposal complete solely because a package directory exists.

Phase 29 delivered [Redis actions](REDIS.md). Verify staging permissions and handling of connection failures.

Phase 30 delivered [Redis Trigger](REDIS.md). Verify staging permissions and handling of connection failures.

Phase 31 delivered [RabbitMQ actions](CONNECTORS.md). Verify staging permissions and handling of connection failures.

Phase 32 delivered [RabbitMQ Trigger](CONNECTORS.md). Verify staging permissions and handling of connection failures.

Phase 33 delivered [Kafka actions](CONNECTORS.md). Verify staging permissions and handling of connection failures.

Phase 34 delivered [Kafka Trigger](CONNECTORS.md). Verify staging permissions and handling of connection failures.

Phase 35 delivered [Amazon S3 actions](CONNECTORS.md). Verify staging permissions and handling of connection failures.

Phase 36 delivered [S3 Trigger](CONNECTORS.md). Verify staging permissions and handling of connection failures.

Phase 37 delivered [Discord actions](CONNECTORS.md). Verify staging permissions and handling of connection failures.

Phase 38 delivered [Telegram actions](CONNECTORS.md). Verify staging permissions and handling of connection failures.

Phase 39 delivered [Telegram Trigger](CONNECTORS.md). Verify permissions before rollout.

Phase 40 delivered [Notion actions](CONNECTORS.md). Verify permissions before rollout.
