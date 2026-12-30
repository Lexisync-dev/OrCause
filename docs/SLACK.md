# Slack Send Message

Use [OAuth account connection](OAUTH.md) as an alternative to manual token setup below. Both use the same workflow node.

Send one plain text message from a published workflow to a public or private Slack channel. The Slack notification and Priority order alert templates both start as disconnected drafts.

## Connect a bot

1. Apply the registered migration `Slack1797660000000` through normal API startup. Configure the same [credential keyring](../packages/credentials/README.md) on API and workers. Keep keys and bot tokens out of workflow JSON. Both services need outbound HTTPS to slack.com.
2. Install a bot in a test workspace with [chat:write](https://docs.slack.dev/reference/methods/chat.postMessage/). Invite it to the destination. For the optional channel browser, grant [channels:read for public channels or groups:read for private channels](https://docs.slack.dev/reference/methods/conversations.list/).
3. In Credentials, add a Slack bot token. Use **Test connection** to check the saved bot identity. This does not check channel membership or posting permissions.
4. In Templates, open **Slack notification** and choose **Use template**. Select Notify Slack, choose the bot, then enter a channel ID or list joined channels. Choose public or private and load more pages if needed. Changing bots clears the channel.
5. Review the sample input. A fixed message or an expression such as `{{ $json.message }}` must resolve to a nonblank string of at most 4,000 characters. Only send data appropriate for that channel.
6. Save and publish. **Run sends a real message.** Check the channel and the node receipt in History. A new run can send another message. For a conditional example, use **Priority order alert** and compare orders above and below 150.

## Contracts and failure behavior

- `POST /playground/credentials/:id/slack/test` accepts an empty object and returns `connected` and `workspaceId` after [auth.test](https://docs.slack.dev/reference/methods/auth.test/).
- `POST /playground/credentials/:id/slack/channels` accepts `{"privateOnly":false,"cursor":""}`. The response has `channels` with IDs and names and a `next` cursor. Continue until the cursor is empty, even if one page has no joined channels. Both endpoints use the existing workspace access controls and disable caching.
- `slackSend` v1 pins the definition, bot credential ID, channel ID, value mode and message in the workflow. Only an active published worker lease can resolve the token for delivery. Rotation updates the secret behind that ID. Verify the new bot belongs to the intended workspace before running. Revocation blocks subsequent resolution.
- The server calls only fixed Slack methods, rejects redirects and bounds each operation to 10 seconds and 1 MiB of response data. A successful send emits `out` with `channel` and `ts`. Errors use fixed messages. Check bot identity, scopes and membership before trying again.
- [Queue quotas](RATE_LIMITS.md) admit one send per account and channel per second. HTTP 429 establishes a shared method cooldown from [Retry-After](https://docs.slack.dev/apis/web-api/rate-limits/). In-process limits stay local. Sends are never automatically replayed.
- Preview, automatic send retries and replay are disabled. A timeout or interrupted worker can leave delivery uncertain. Check Slack before rerunning. There is no exactly-once guarantee.
- Downgrade requires removing or migrating Slack credential records first, including revoked records. The older constraint rejects their kind.

## Verification

The [integration test](../tests/integration/slack.test.ts) runs the API and worker processor against isolated storage and intercepts Slack requests. The [browser test](../apps/web/e2e/slack.spec.ts) publishes a synthetic draft without running it. Use the [verification matrix](PROJECT_CONTEXT.md#verification-matrix). Neither test needs a live token.

[Slack Trigger](SLACK_TRIGGER.md) uses the indexed subscription source ID to isolate installations. Deactivate source-bound subscriptions before reverting migration 1797710000000.
