# Shared integration rate limits

In queue mode the API, workers and scheduler use the same deployment Redis. Keep the API and worker Redis configuration consistent and run the scheduler for due waits. The existing PostgreSQL wait columns and transition journal are enough. No new migration or client secret is required.

## What happens to a request

1. After debugger holds, a leased worker selects the approved HTTP target or the GitHub or Slack account from the published graph. OAuth uses the verified subject. Manual credentials use the credential ID, so duplicate manual credentials for one external account are counted separately.
2. The worker requests admission under the run lock. One Redis script reads server time, checks expiring cooldowns and rolling windows, and reserves every applicable window together. A denial spends no quota. Keys hash the hierarchical identities. Redis does not receive the token, URL, channel name or workflow payload.
3. On denial, the worker checks its lease using the database clock, sets the waiting node and deadline and records a suspend transition. The worker releases the lease without opening an attempt. The scheduler dispatches the same run when due. Completed outputs are restored and the worker checks admission again, even on repeated waits. Cancellation is supported. A debugger continue action cannot release a quota wait.
4. An admitted operation still needs a valid lease, current credential and published permission. A reservation may go unused after cancellation, validation failure or worker loss. It expires naturally. No automatic refund is attempted.
5. A provider response can extend a cooldown for future calls. **A request already sent is never replayed by the limiter**, including a 429 response. Existing error routing applies. Inspect the original outcome before manually rerunning a write.

## Policies

| Integration  | Window and cooldown                                                                                                                                                                                |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Slack        | One admission per second per account and channel for chat.postMessage. HTTP 429 blocks the affected method for the account.                                                                        |
| GitHub       | HTTP 429, rate-related 403 and exhausted remaining quota block the account. The later of Retry-After and an exhausted reset deadline wins. Ordinary permission errors do not establish a cooldown. |
| HTTP Request | Optional requestsPerMinute from 1 through 10000 per approved method, URL and credential, including anonymous targets. HTTP 429 and 503 with Retry-After protect future calls.                      |

Retry-After accepts seconds and HTTP dates. A missing usable deadline on a throttle defaults to 60 seconds. One cooldown is capped at 30 days. API connection tests and discovery check quotas synchronously. OAuth exchanges and installation identity checks are separate. In-process mode retains local limits and has no cross-process coordination.

## Operations

- The builder shows the waiting node, provider, scope and next check in Results and History. The API adds `wait.rateLimit` with `provider`, `scope` and `retryAfterMs`. Use `wait.resumeAt` for the current deadline. It is the next eligible check, not a guaranteed dispatch time.
- A failed Redis admission defers the node for 15 seconds with scope `unavailable`. Dispatch requires Redis recovery. A failed cooldown write leaves the provider response intact. Worker telemetry uses `quota.acquire` and `quota.cooldown` operations, with provider in the mode label and no user identifiers in metric dimensions.
- The implementation targets the existing standalone Redis service. Restarting a worker preserves quotas. Losing Redis data clears the limits. PostgreSQL still retains suspended runs. For isolation use a dedicated Redis deployment per environment.
- Verify with [Redis concurrency tests](../packages/rate-limiter/tests/redis.test.mjs), [worker coverage](../tests/integration/http-request.test.ts) and the [Playwright scenario](../apps/web/e2e/rate-limiter.spec.ts). Set TEST_REDIS=1 only for isolated Redis tests. The browser scenario starts a loopback HTTP fixture on port 26303.
