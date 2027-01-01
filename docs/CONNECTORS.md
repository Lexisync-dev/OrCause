# Worker connectors

Use the same approved JSON profile arrays on the API and worker. Add the matching credential with its profile ID and secret under Credentials. Keep the shared credential keyring in sync and let the API run migrations. The scheduler only needs profiles for activated sources. Enforce outbound network restrictions and provider-side resource permissions. Local plaintext is restricted to local mode. Use verified TLS in staging and production.

In the builder choose a connection and operation, then expand Example arguments. Use fixed JSON, expressions or mapping. Save, publish and run. Recorded results are available after execution. No live preview, automatic node retry or replay. A failed run or cancellation cannot undo an external effect. Verify the provider outcome before manually rerunning. Results are limited to 60,000 bytes and stored in run history. Never pass credentials through arguments.

## RabbitMQ

Set WORKFLOW_RABBITMQ_TARGETS to an array of approved profiles. For example:

```json
[
  {
    "id": "orders",
    "host": "broker.example.org",
    "vhost": "/",
    "user": "sender",
    "queues": ["orders"],
    "allowPublish": true
  }
]
```

Use a dedicated AMQP password. Defaults to AMQPS 5671. Inspect checks an existing queue and reports pending messages and consumers. Publish needs explicit allowPublish and a routable queue. Supply a unique stable messageId and JSON message of at most 48,000 bytes. The adapter sends a persistent message via the default exchange, checks mandatory returns and waits for publisher confirms. A confirmation does not indicate consumer completion. Use durable queues. The node never creates topology. Run `bash scripts/test-rabbitmq.sh` for isolated verification.

### RabbitMQ Trigger

Enable allowConsume for the profile on both API and scheduler. Choose a dedicated existing queue, publish, then activate from Manage triggers. Existing messages are eligible. Each scheduler check fetches one message with manual acknowledgments. Use unique stable AMQP messageId values (up to 128 characters) and UTF-8 JSON bodies up to 48,000 bytes. Workflow input contains queue, messageId and message under $json.body.data.

Acknowledge only after event and run admission commit. A disconnected broker can redeliver. The same messageId on the same source and trigger deduplicates, including across version changes. Workflow failure after admission does not requeue messages. Invalid messages can block the queue. Configure broker redelivery limits and dead-letter handling. Do not share a queue between workflows expecting independent copies.
