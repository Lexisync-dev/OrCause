# Integration triggers

Phase 15 extends the [Webhook Trigger](WEBHOOK_TRIGGER.md). Use **Standard webhook** for an existing sender with an X-Webhook-Secret. Choose **Signed JSON** for a sender you control that can sign an event envelope. The two modes use different URLs and authentication. Use the dedicated [GitHub Trigger](GITHUB_TRIGGER.md) for GitHub repository hooks.

For scheduler-managed streams see [MongoDB Trigger](MONGODB_TRIGGER.md). The following activation steps apply to webhook senders.

## Activate and test

1. Save a POST Webhook Trigger with an active webhook credential and connect it to Output. Omit Respond to Webhook because subscription deliveries always acknowledge asynchronously.
2. In the builder or **Manage triggers**, choose Signed JSON and select created, updated or deleted. In the builder, **Use example event for previews** sets synthetic input without starting a run. The standard test listener remains independent.
3. Publish and activate the saved version. Copy the **Production URL**. Configure the sender to use that exact absolute URL. Keep the webhook secret in the sender's secret store.
4. Sign and send a sample using Bun with TRIGGER_URL and TRIGGER_SECRET supplied through the environment. Use the same event ID for retries.

```ts
import { createHmac } from "node:crypto";
const url = new URL(process.env.TRIGGER_URL!);
const subscription = url.pathname.split("/").at(-1);
const timestamp = String(Math.floor(Date.now() / 1000));
const body = JSON.stringify({
  id: "order-42",
  type: "created",
  body: { order: 42 },
});
const signature = createHmac("sha256", process.env.TRIGGER_SECRET!)
  .update(`${subscription}.${timestamp}.${body}`)
  .digest("hex");
const result = await fetch(url, {
  method: "POST",
  redirect: "error",
  body,
  headers: {
    "Content-Type": "application/json",
    "X-Trigger-Timestamp": timestamp,
    "X-Trigger-Signature": signature,
  },
});
console.log(result.status);
```

5. Inspect **Latest triggered runs**. The workflow receives the standard POST envelope with eventId and body containing provider, type and data. Only matching events create runs. A successful unmatched delivery updates the last check time. A duplicate does not update the last received time.

## API and reliability

GET /playground/workflows/:id/webhook includes available integrations and current subscription health. POST the existing activation body with an additional integration object containing provider and event. For signed events use provider `signed-json`. Omit integration for standard mode and for deactivation. The active published version remains pinned until another activation. Deactivate before changing source or event. Deactivation deletes the subscription and invalidates its URL. Reactivation issues a new URL. The standard live URL rejects deliveries while an integration is active.

POST /webhooks/integration/:id accepts uncompressed application/json up to 64 KiB. The signature is lowercase hexadecimal HMAC-SHA256 over the subscription UUID, a dot, the Unix timestamp in seconds, a dot and the original bytes. The timestamp must be within five minutes. Event IDs use 1–128 ASCII letters, digits, underscores, dots, colons or hyphens. Keep the normalized event under 64,000 bytes. Never send secrets in event data. Workflow inputs persist.

HTTP 202 acknowledges accepted, filtered and repeated deliveries. Invalid signatures return 401, inactive subscriptions 404, and conflicting reuse of an admitted event ID 409. A 503 can follow a committed admission. Retry with a fresh signature and unchanged ID and content. PostgreSQL records one run per trigger, provider and event ID even across reactivation. The scheduler retries unacknowledged dispatch using the same run ID. Duplicate queue submissions are possible. The existing worker lease controls execution.

## Adapter authors

See [contracts](../packages/triggers/src/providers/contracts.ts), [registry](../packages/triggers/src/providers/registry.ts) and the [integration fixture](../tests/integration/webhooks.test.ts). Register server-owned adapters in the same registry for the API and scheduler. The current webhook transport implements the signed JSON protocol. A provider with a different signing scheme needs a dedicated verifier. Never pass vault keys or provider tokens through descriptors, cursors or run input.

The scheduler also supports [PostgreSQL polling](POSTGRES_TRIGGER.md) using a read-only role, stable keys and an optional timestamp.

The scheduler registers [GitHub issue polling](GITHUB_TRIGGER.md) separately from public webhook providers. Poll adapters receive credential references from pinned versions. The scheduler resolves secrets in the vault. Returning `hasMore` requires cursor progress and schedules a catch-up check after ten seconds. A poll adapter supplies a 10-second to one-day interval and a cancellable read of at most 50 events with a non-secret cursor of up to 2048 characters. Use the shared rate limiter and approved transport when implementing an external provider. The scheduler claims up to five subscriptions per pass. Each poll has a 10-second timeout and a 30-second lease. The cursor advances atomically with matching runs after rechecking the subscription and pinned version. Failed polls retain their cursor and back off from 15 seconds to one hour. Deactivating discards the cursor. Deduplication records remain until a retention policy is implemented.

The API runs migration 1797690000000. Upgrade API and scheduler together. Before rollback drain pending events and deactivate subscriptions. The down migration clears provider activations and removes subscription and deduplication data. Existing workflow runs remain.

## Verification and monitoring

The API records `integration.receive` duration and count through the shared telemetry exporter. A filtered event and a duplicate have separate outcomes, even though both return 202. Admission succeeds before queue dispatch. Monitor scheduler events `integration.poll_failed` and `integration.dispatch_failed` alongside pending rows in `integration_events`. Never use payloads, signatures or subscription IDs as metric labels.

After building the web app, run `bun run --cwd apps/web test:e2e integration-triggers.spec.ts` with the local test browser configured. This uses temporary databases and runs a signed delivery through a worker. The [database tests](../tests/integration/webhooks.test.ts) also exercise dispatch failure, subscription rotation, polling races and stale cursors.
