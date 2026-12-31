# Google workflow actions

Start with [Google OAuth](OAUTH.md). Enable the relevant API in the Google Cloud project. Use the same Google web client, origin and credential keyring on API and worker. Existing deployments must recreate both services. No additional migration follows GoogleOAuth1797720000000.

Choose a service in Credentials. Each consent requests identity, verified email and just the selected service permission. The original Connect Google option stays identity-only. OAuth start and callback accept an optional service with provider google. The scope list is bound to the browser authorization attempt. Reconnection must match both service and subject. Connect again for a different permission. Unexpected extra or missing scopes fail authorization.

## Gmail Send Email

Enable the Gmail API and choose **Connect Gmail** (`service=gmail`, `gmail.send`). Add Gmail Send Email after a trigger. Select a Gmail account, one plain email address and a single-line subject (up to 180 characters). Enter a fixed message or use an expression like `{{ $json.message }}` resolving to a nonempty string of up to 16,000 characters. Save and publish.

The worker sends [one UTF-8 plain text email](https://developers.google.com/workspace/gmail/api/guides/sending) as the connected account. The output port returns only `id` and `threadId`. The node does not read mail, support HTML, attachments or choose a different sender. The subject, destination and fixed message are workflow configuration. Keep sensitive content out of shared exports.

## Execution guarantees

Publication requires a matching active grant. Workers recheck the pinned node, credential scope, revision and lease. Each operation uses a fixed API endpoint, a bounded response and a ten-second transport timeout. The shared queue limiter caps each account at 30 requests per minute per action. This local policy cannot guarantee external quota availability.

Preview, automatic retry and replay are disabled for external writes. A timeout can occur after the provider accepted the request. Verify the destination before manually retrying or rerunning. Revoking a credential prevents subsequent use but cannot withdraw an accepted request.

The Google integration tests in `tests/integration/google.test.ts` substitute provider responses and use a disposable PostgreSQL database. Never use live credentials in these tests.
