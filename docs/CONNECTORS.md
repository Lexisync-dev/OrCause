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

## Kafka

Set WORKFLOW_KAFKA_TARGETS to an array such as:

```json
[
  {
    "id": "sales",
    "host": "kafka.example.org",
    "user": "producer",
    "topics": ["orders"],
    "allowPublish": true
  }
]
```

The bootstrap broker defaults to verified TLS on port 9093. Choose mechanism scram-sha-512 (default), scram-sha-256 or plain. Restrict network access and trust all brokers advertised by this cluster. The disposable local fixture uses mechanism none with TLS disabled and a placeholder password. Use scoped topic ACLs. Test connection inspects the first topic. Publish requires an existing topic, key of up to 256 characters and JSON message of at most 48,000 bytes. Producer retries and automatic topic creation are disabled. The key selects a partition and does not guarantee deduplication. Inspect offsets returns partition low and high offsets as strings. Run `bash scripts/test-kafka.sh` with an isolated single-broker fixture.

### Kafka Trigger

Set allowConsume on the API and scheduler profile. Grant topic read and group access for orcause- prefixed groups. Use a dedicated non-compacted topic with up to 24 partitions. Activation starts at each high watermark. Subsequent reads seek to the PostgreSQL checkpoints and admit up to 50 records per batch. The input data includes topic, partition, string offset, UTF-8 key and JSON message (null for tombstones). Invalid or oversized JSON blocks progress. Retention gaps, cluster endpoint changes and partition count changes pause polling. Reconcile missing records before reactivating. Never recreate a topic under an active subscription.

## Amazon S3

Set WORKFLOW_S3_TARGETS on the API and worker to an array like this.

```json
[
  {
    "id": "sales",
    "region": "us-east-1",
    "bucket": "example-data",
    "prefix": "orders/",
    "accessKeyId": "EXAMPLEFIXTUREID"
  }
]
```

Replace the example access key ID and use the matching secret access key as the credential password. Scope IAM ListBucket to the prefix and GetObject to matching objects. Test connection lists one key. Use full keys including the prefix. List pages contain at most 40 objects. Supply the returned token for the next page. Head reads metadata. Get decodes UTF-8 up to 48,000 bytes. Put overwrites text and needs both allowWrites and PutObject. Enable bucket versioning for recovery. The driver uses one attempt with signed HTTPS requests and standard regional endpoints, without ambient AWS credentials.

### Amazon S3 Trigger

Add `"queue":{"account":"123456789012","name":"sales-created"}` to the approved profile on API and scheduler. Use a dedicated standard SQS queue in the same region with a source account and bucket restricted policy. Configure [direct notifications](https://docs.aws.amazon.com/AmazonS3/latest/userguide/notification-how-to-event-types-and-destinations.html) for one event family and prefix. Grant GetQueueAttributes, ReceiveMessage and DeleteMessage on that queue. Pick the matching queue name and event in the builder.

Activation checks the queue ARN. Each read leases one message for 60 seconds. The scheduler [decodes object keys](https://docs.aws.amazon.com/AmazonS3/latest/userguide/notification-content-structure.html) and admits metadata for up to 50 records. It deletes only after commit. Existing notifications are eligible. Duplicate records deduplicate by object identity, operation and sequencer. Delivery order is not guaranteed. Configure a dead-letter queue for malformed, oversized or mismatched notifications. S3 test events are acknowledged without creating runs.

## Discord

Use WORKFLOW_DISCORD_TARGETS with an array such as `[{"id":"alerts","channels":["123456789012345678"],"allowSend":true}]`. Use a bot token as the password. Test checks the first channel. Grant View Channel and, where needed, Read Message History or Send Messages. Discord may omit content without message content access. List returns up to ten recent [messages](https://docs.discord.com/developers/resources/message). Send accepts plain message content up to 2,000 characters, with mention parsing disabled. A failed or rate-limited response is surfaced as an operation failure. Check delivery before retrying.

## Telegram

Set WORKFLOW_TELEGRAM_TARGETS to `[{"id":"alerts","chats":["-1001234567890"],"allowSend":true}]` with your actual chat IDs as strings. Save the credential as profile ID, colon and complete BotFather token including its internal colon. Test uses getMe. Get chat returns selected public details. Send uses plain text with link previews disabled and returns the chat ID, message ID and date. The bot must already have access to the chat. The [Bot API](https://core.telegram.org/bots/api) embeds tokens in request paths. Keep proxy URL logging off.

### Telegram Trigger

Enable allowPolling in WORKFLOW_TELEGRAM_TARGETS on the API and scheduler. Use a dedicated bot with no webhook or other poller. Select Telegram Trigger, its credential and an approved numeric chat ID, then publish and activate. Activation checks getWebhookInfo and getChat without fetching messages. The scheduler requests up to 20 updates, including pending ones. Only matching messages create runs. Other updates on the bot are consumed too. Input includes chatId, messageId, updateId, date and text or caption. Media is not downloaded.

The [Bot API](https://core.telegram.org/bots/api#getupdates) acknowledges prior updates on the next request with the committed offset. A rollback can redeliver the same update. Delivery relies on Telegram retention. Deactivate before switching bots or moving a trigger.

## Notion actions

Set WORKFLOW_NOTION_TARGETS on API and workers. For example, use `[{"id":"notes","pages":["11111111-1111-4111-8111-111111111111"],"allowAppend":true}]` with actual page IDs. Share each page with an internal integration and save its token in Credentials with the matching profile ID. The driver pins [Notion API version](https://developers.notion.com/reference/versioning) 2025-09-03. For manual credentials, Test connection reads the first configured page. [Notion OAuth](OAUTH.md#notion-account-setup) also supports page selection through a public connection. Its identity check is separate from page access.

Get page returns ID, title, URL and edit time. List page blocks reads up to 20 direct children and returns the next cursor. Copy that cursor into the next call to continue. Rich text is flattened and unsupported content returns null text. [Append paragraph](https://developers.notion.com/reference/patch-block-children) requires Insert content permission and allowAppend. It accepts up to 2,000 characters and returns the created block ID. Check the destination before rerunning an ambiguous write.
