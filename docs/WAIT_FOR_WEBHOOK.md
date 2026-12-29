# Wait for Webhook

Use **Wait for Webhook** to pause a running workflow until another system posts a JSON object. The worker releases its slot while the run waits. A [Webhook Trigger](WEBHOOK_TRIGGER.md) starts a new run, and [Wait](WAIT.md) resumes on a timer alone.

## Start from a template

Download [Wait for Webhook · Order receipt](examples/wait-for-webhook.json) and use **Workflows → Import JSON**. Select a webhook credential and create the draft. Publish and run it, then send the [example request](#try-a-callback) to the URL in Execution results. **Receipt received** returns the original order and the reply. Run again without replying and **No reply in time** returns the order with `timedOut: true` after five minutes. To test faster, set the timeout to 10 seconds before publishing.

## Try a callback

1. In **Credentials**, create a webhook secret and keep its value available to the sender. The API must have a credential encryption key configured.
2. Connect **Manual trigger → Wait for Webhook → Output**. Give the trigger the sample input `{"amount":42}`.
3. Select the secret in the wait node. Keep the default 15-minute timeout and **Fail workflow**. Save, publish and **Run**. Draft **Test** cannot create a durable callback.
4. In **Execution results** or **History**, copy **Callback URL** once the run is waiting. The URL belongs to this run and node. It is generated when execution reaches the node. An earlier HTTP Request cannot insert this URL into its own request.
5. Set `CALLBACK_URL` to the copied address and supply `WEBHOOK_SECRET` privately in the sender's environment. Send a synthetic receipt from a client that can reach the API.

```sh
curl -i -X POST "$CALLBACK_URL" \
  -H "X-Webhook-Secret: $WEBHOOK_SECRET" \
  -H 'Content-Type: application/json' \
  --data '{"receipt":"confirmed"}'
```

Expect HTTP 202 and `{"accepted":true}`. The same run resumes on the next scheduler scan, usually within a few seconds when a worker is available. The **Received** output (`out`) carries the following value.

```json
{
  "input": { "amount": 42 },
  "body": { "receipt": "confirmed" }
}
```

Use `{{ $json.body.receipt }}` and `{{ $json.input.amount }}` in the next node. Repeat the request to see HTTP 410. A full rerun generates a fresh address when it reaches the wait. Skipped nodes create no address.

## Expiry and cancellation

Choose a whole duration from one second to 30 days. The deadline starts when the worker registers the callback. A debugger stop before the node delays registration until you continue.

- **Fail workflow** ends the run with `WEBHOOK_TIMEOUT` if no valid body arrived in time.
- **Use timeout output** adds a `timeout` port. Connect it to a fallback step. On expiry it receives `{"input":{"amount":42},"timedOut":true}` for the example above. Only the selected route executes.
- Cancelling the run closes its pending callback. A reply accepted just before cancellation can still have a recorded receipt. It cannot restart a cancelled run.

## API and storage

The [definition](../packages/node-definitions/src/flow-control/wait-for-webhook.ts) uses kind `waitForWebhook`. The string settings are `credentialId`, `amount`, `unit` (seconds, minutes, hours or days) and `onTimeout` (`fail` or `route`). Publishing requires an active webhook credential in the same workspace. Imports prompt for a replacement credential.

Run status and history expose `wait.nodeKey`, `wait.resumeAt` and `wait.callback` while suspended. The callback contains `url`, `expiresAt` and nullable `receivedAt`. After acceptance, `resumeAt` moves to the receipt time. The original expiry remains available until resumption.

`POST /webhooks/resume/:id` requires the current `X-Webhook-Secret` even in local mode. Rotation takes effect on the next request. An event ID is optional. The one-time UUID identifies the checkpoint. The [webhook limits](../packages/triggers/README.md#request-limits) apply, including a 64 KiB normalized event limit. Only the JSON body is stored as callback data. Keep sensitive information out of the body because workspace readers can inspect run history.

| HTTP          | Meaning                                                                                                                    |
| ------------- | -------------------------------------------------------------------------------------------------------------------------- |
| 202           | The first valid response was committed. Downstream processing is asynchronous.                                             |
| 400, 413, 415 | Invalid input, oversized event or wrong content type. A rejected request leaves a pending callback available until expiry. |
| 401           | Missing, incorrect or revoked secret.                                                                                      |
| 404, 405      | Unknown or unavailable callback, or a GET request instead of POST.                                                         |
| 410           | An authenticated request reached an already received, expired or closed callback.                                          |

The [receiver](../packages/triggers/src/webhook-callbacks.ts) locks the run and checks the PostgreSQL clock. Receipt and deadline update commit together, even when the scheduler is offline. The worker consumes the persisted outcome after claiming the run. A lease takeover reuses that outcome without opening another callback. Downstream external effects still need their own idempotency strategy.

## Deployment and checks

Deploy matching API, scheduler, worker and web builds. API startup applies [migration 1797640000000](../packages/database/src/migrations/1797640000000-webhook-callbacks.ts). The existing scheduler dispatches due waits in queue mode. In-process mode scans them in the API. No additional service is required.

The default local address uses the loopback API port. For remote senders set `WORKFLOW_WEBHOOK_BASE_URL` on the API to the externally reachable HTTPS base, including any proxy prefix. Without it production returns a relative path. Follow the [ingress deployment notes](../packages/triggers/README.md#deployment).

See [integration cases](../tests/integration/wait-for-webhook.test.ts) for authentication, races, expiry, cancellation and recovery. The [browser test](../apps/web/e2e/wait-for-webhook.spec.ts) publishes a draft and checks both builder views and the final worker output.
