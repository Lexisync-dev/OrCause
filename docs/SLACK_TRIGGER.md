# Slack Trigger

One deployment receives events for one Slack app and team. Sending messages via OAuth or a bot token is independent. The trigger never asks the builder for a signing secret.

## Configure

1. Run database migrations through `1797710000000`. Configure the API with `SLACK_EVENTS_APP_ID`, `SLACK_EVENTS_TEAM_ID`, `SLACK_SIGNING_SECRET` and a public HTTPS `WORKFLOW_WEBHOOK_BASE_URL`. Use the signing secret from Slack's app settings. Keep it in server secret storage.
2. Forward POST requests to `/webhooks/slack/events` with the original JSON bytes and signature headers intact. In [Slack Event Subscriptions](https://docs.slack.dev/apis/events-api/) enable events and enter this URL from Manage triggers. The API answers signed URL verification challenges even before activation.
3. Choose the minimum subscriptions and permissions needed. Install or reauthorize the app in the configured team and grant it access to the intended channels. Use `app_mention`, `reaction_added`, `reaction_removed`, `channel_created` or subscribe to `message.channels` and/or `message.groups` for Message.
4. Choose Slack Trigger in the builder, set the event and optionally an exact C or G channel ID. An empty channel accepts all matching channels. Use the sample to preview expressions, then save, publish and activate from Manage triggers. Activation pins a published version. Deactivation stops new admissions for that workflow only. Changing app or team requires reconnecting subscriptions.

## Delivery

The API checks [Slack signatures](https://docs.slack.dev/authentication/verifying-requests-from-slack/) within five minutes, the app and team, and a 64 KiB body limit. It ignores bot messages, message subtypes, direct messages and unsupported events. External shared channel callbacks are rejected. The run input contains `eventId`, `body.provider` (slack), `body.type` and `body.data` with team, channel, user and event-specific text, timestamp, reaction or channel name. Message text becomes workflow data. Avoid collecting sensitive channels.

Matching workflows admit runs in one transaction before acknowledgment. The same event ID and data produce one run per trigger. Conflicting reuse returns 409. The scheduler dispatches pending runs to workers. Inspect delivery history if Slack retries. Large subscriber counts or lock contention can delay acknowledgment. Load-test before high-volume deployment.

For local verification build the web app and run `WORKFLOW_E2E_SLACK=1 bun run --cwd apps/web test:e2e slack-trigger.spec.ts` with Chrome and disposable containers. This uses generated signing material and never contacts Slack.
