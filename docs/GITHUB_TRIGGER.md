# GitHub Trigger

Use this trigger to start a workflow on push, pull request, issue, issue comment, release, star, fork, branch or tag creation, or GitHub Actions workflow run events. Each published version selects one repository and one event.

## Issue updates without HTTPS

Choose **GitHub Trigger → Issue updates (poll)**, select an account with repository issue read access and enter `owner/repository`. Publish and activate the version. The scheduler uses the same GitHub credential keyring, OAuth settings and queue-mode quota service as hook registration. No webhook permissions, inbound endpoint or new database migration are needed after Phase 17.

The first cursor starts at activation to avoid historical imports. The scheduler checks [repository issues](https://docs.github.com/en/rest/issues/issues#list-repository-issues) in ascending update order, 20 records per page. Pull requests are skipped. Checks run approximately every minute, or every ten seconds while additional pages remain. A rolling overlap and stable snapshot ID suppress duplicate runs. Deactivating drops the cursor. Reactivation starts from the new activation time.

Use `$json.body.data.repository.full_name` and `$json.body.data.issue` (id, number, title, state, updated_at). No issue body, author, or comments are copied. The event type is `issue_updates`. This is a snapshot feed. Rapid edits can collapse into one update, and late indexing or changing page boundaries can miss changes. Use the Issue webhook for individual actions.

Manage triggers shows the last check, next scheduled check, last update and consecutive failures. Check repository access, scheduler connectivity and provider quotas when retries persist. Revocation or rotation during a read prevents that page from committing. A failed page retains its cursor.

## Webhook setup

1. Start the API first to apply migration 1797700000000. The scheduler needs the API credential keyring, GitHub OAuth settings, shared Redis in queue mode and outbound access to api.github.com. Compose supplies these settings. Keep previous encryption keys while hooks use them.
2. Set WORKFLOW_WEBHOOK_BASE_URL to a public HTTPS base routed to the API. Route only POST /webhooks/github/:id through a development tunnel. Keep the local workspace private. Preserve the exact body and signature headers. Do not log request bodies or credentials. The [OAuth callback](OAUTH.md) still uses the web origin.
3. Connect a GitHub account allowed to manage repository hooks. For fine-grained tokens give the selected repository Webhooks read and write. See [GitHub webhook permissions](https://docs.github.com/en/rest/repos/webhooks).
4. Select GitHub Trigger, choose the account, browse repositories, and choose an event. A blank action accepts all actions. Branch names match exactly, including case. Pull requests use the base branch. Tag deliveries cannot match a branch filter. Use the example event to preview expressions without sending requests.
5. Connect Output, publish and activate under Settings or Manage triggers. Registration happens asynchronously. Wait for Listening on GitHub. Send a matching test event in a disposable repository. Check the execution history and redeliver the same event to verify it does not create another run.
6. Deactivate before switching versions, changing the callback origin or revoking the credential. Wait for cleanup before removing access. If permission is lost, restore access or remove the hook manually on GitHub and reconnect. Rollback requires an empty github_hooks table.

## Delivery and recovery

Use the existing webhook activation route with action activate, github true, the workflow revision and expected activeVersionId. The published node supplies all other settings. The scheduler leases four jobs per pass for two minutes. It checks up to ten pages of 100 hooks, matches the unique URL, verifies a known remote ID before modification, and reconciles hourly. Failures retry after 15 seconds up to one hour. A lost response can cause repeated API calls. Removal disables local admission immediately. Remote cleanup can lag.

POST /webhooks/github/:id accepts uncompressed JSON up to 1 MiB. Each subscription has its own encrypted signing key. The API checks [GitHub signatures](https://docs.github.com/en/webhooks/using-webhooks/validating-webhook-deliveries), repository and active connection before admission. A ping, filter miss or duplicate returns 202. A conflicting delivery ID returns 409. The signed body excludes delivery headers. Treat delivery IDs as deduplication keys only. Never expose the callback to unsigned proxy rewrites. Events are deduplicated by trigger, provider and delivery ID across reactivation.

Workflow input contains eventId and body.provider, body.type and body.data. Use `{{ $json.body.data.repository.full_name }}` or `{{ $json.body.data.pull_request.number }}`. The [normalizer](../packages/triggers/src/providers/github-event.ts) selects fields and enforces the SDK payload limit. Treat all repository text as untrusted input. Monitor integration.receive, github.hook_sync and github.hook_failed. Remote provider credentials and hook secrets stay outside the graph.
