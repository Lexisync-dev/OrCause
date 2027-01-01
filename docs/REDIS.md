# Redis actions

A Redis v1 node runs on a leased worker. Use a dedicated external instance, separate from queue Redis and rate limits. The API applies the Redis credential migration on startup. Configure the same credential keyring and WORKFLOW_REDIS_TARGETS JSON array on the API and worker. The profile is an administrator allowlist. Reserve infrastructure aliases at the network layer too.

## Local demo

Append `:compose.redis-demo.yaml` to COMPOSE_FILE in your ignored local .env (start with compose.yaml if unset). Set DEMO_REDIS_PASSWORD to a new random hex password. Append the following entry to the WORKFLOW_REDIS_TARGETS JSON array.

```json
{
  "id": "cache",
  "host": "redis-demo",
  "user": "demo",
  "prefix": "demo:",
  "tls": "disable",
  "allowWrites": true,
  "allowScan": true,
  "allowPublish": true
}
```

Start the stack using `./scripts/podman.sh`. Create a Redis credential using target ID cache and the demo password. Test the connection. Seed the local demo with this command.

```sh
./scripts/podman.sh exec -T redis-demo sh -c 'REDISCLI_AUTH="$DEMO_REDIS_PASSWORD" redis-cli --user demo set demo:order:42 paid'
```

Choose **Redis cache lookup**, select the credential, inspect the key, save, publish and run. The Get result is `{"operation":"get","result":"paid"}`. Use `$json.result` downstream. Inspect key reads type and TTL only. Recorded previews do not contact Redis.

## Limits

Use verified TLS (default), a dedicated ACL user and a mandatory prefix ending in a colon. The port defaults to 6379. Plaintext requires local mode. Database 0, single endpoint, UTF-8 text. Deny access to unrelated keys and channels with Redis ACLs. Writes, SCAN and PUBLISH require separate profile opt-ins. SCAN is suitable only on dedicated instances. It can expose key names even with key ACLs. Never place secrets in arguments or returned values, which persist in workflow history.

Use fixed JSON, an expression returning an object, or Build mapping. The builder shows operation-specific examples. Keys and channels omit the prefix. Lists push right and pop left. Ranges have zero-based offsets. TTL and expiration use seconds. SET without TTL clears an existing expiry. Scan uses a string cursor and COUNT hint, repeat until cursor "0". Pages can be empty or contain duplicates. Hash get all and set members allow 100 entries. Stream read starts strictly after the given ID and returns ordered field pairs. Publish returns the live subscriber count. Responses above 60,000 bytes fail. Keep source values small since size validation happens after retrieval.

No automatic retries, replay or draft execution. Cancellation and transport errors can leave a completed mutation on the server. Check the destination before rerunning. Credential changes require an active matching grant at execution. Run `bash scripts/test-redis-adapter.sh` for disposable Redis coverage and the redis.spec.ts browser suite after building the web app.

## Phase 30 · Redis Trigger

Add the same target and credential keyring to the scheduler. Select **Watch Redis orders**, choose a connection, publish and activate the version. Stream entry requires XRANGE and XREVRANGE. It starts at the last existing entry. Add a new entry after activation.

```sh
./scripts/podman.sh exec -T redis-demo sh -c 'REDISCLI_AUTH="$DEMO_REDIS_PASSWORD" redis-cli --user demo xadd demo:orders "*" id 42'
```

The scheduler admits up to 50 entries per check and commits their IDs in PostgreSQL. Keep entries until after consumption. Removing the previous checkpoint entry, trimming it or changing source identity pauses delivery. Reconcile missing orders before deactivating and starting over. Use $json.body.data.id and $json.body.data.fields for the entry ID and ordered pairs.

For Pub/Sub, enable allowSubscribe on the profile, grant SUBSCRIBE plus the scoped channel ACL and select **Pub/Sub message**. Use a single scheduler. Wait for its first successful check before publishing. The scheduler maintains up to 32 listeners, each buffering up to 200 messages and expiring after 60 seconds without renewal. Failed admission retries stable IDs while the connection survives. Disconnects, scheduler restart, overflow, messages over 48,000 bytes and activation gaps can lose data. Use Streams for durable processing. Read $json.body.data.channel and $json.body.data.value.
