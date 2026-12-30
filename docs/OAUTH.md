# Connect GitHub and Slack with OAuth

OAuth grants workspace workflows access to a provider account. Workspace login stays separate. Existing [GitHub personal tokens](GITHUB.md) and [Slack bot tokens](SLACK.md) still work.

## Configure the deployment

1. Set the existing WORKFLOW_CREDENTIAL_KEYS keyring consistently on the API and worker. Keep old keys until rewrapping is complete. Apply migration OAuth1797680000000 through normal API startup before starting workers.
2. Set OAUTH_WEB_ORIGIN on web, API and worker to the exact browser origin, such as `https://work.example`. Omit a trailing slash, path, query or fragment. For GitHub only, WORKFLOW_ENV=local also accepts HTTP on localhost or 127.0.0.1. Use the same hostname throughout.
3. Register the app and exact callback below. Supply client IDs and secrets only to API and worker, and GitHub settings to the hook scheduler. Compose maps the variables from [.env.example](../.env.example). Keep populated files private. Recreate affected services after configuration changes.
4. Keep the workspace access controls enabled on HTTPS deployments. Preserve request origin, cookies and workspace authorization at the proxy. Exclude callback query strings, cookies, authorization headers and OAuth request bodies from access logs and tracing. The browser must return to the same authenticated workspace.

| Provider                                                                                                  | Callback example                             | Server configuration                                                                                                                                                                                 |
| --------------------------------------------------------------------------------------------------------- | -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [GitHub OAuth App](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps) | `https://work.example/oauth/callback/github` | OAUTH_GITHUB_CLIENT_ID and OAUTH_GITHUB_CLIENT_SECRET. OAUTH_GITHUB_SCOPE defaults to public_repo. Use repo only when private repository access is required.                                         |
| [Slack app](https://docs.slack.dev/authentication/installing-with-oauth/)                                 | `https://work.example/oauth/callback/slack`  | OAUTH_SLACK_CLIENT_ID and OAUTH_SLACK_CLIENT_SECRET. Add bot scopes chat:write and channels:read. Set OAUTH_SLACK_PRIVATE=true and add groups:read for private channel discovery. HTTPS is required. |

Use Slack's confidential server installation flow for a workspace bot. Leave the [public-client PKCE option](https://docs.slack.dev/authentication/using-pkce/) off. [Slack token rotation](https://docs.slack.dev/authentication/using-token-rotation/) is supported when the provider issues refresh tokens.

## Verify and operate

- Open Credentials. Only configured providers with a usable keyring appear. Review requested scopes, connect and consent. A second start for the same provider in this browser replaces the pending browser binding. Return within ten minutes.
- Review granted scopes and use **Test connection**. For GitHub, run the read-only open issues template against an approved repository. For Slack, invite the bot to an approved test channel before sending a message. Checking identity alone does not establish resource permissions.
- **Reconnect** preserves references and requires the same GitHub user ID or Slack team and bot IDs. Concurrent edits invalidate the attempt. To switch identities, create a separate credential and update affected drafts.
- **Disconnect account** lists affected workflows and erases the local encrypted grant. Existing in-flight requests can complete. Remove the grant at GitHub or uninstall the Slack app separately if needed. Check other users of the installation before doing that. Removing server configuration alone does not revoke saved tokens.
- If a callback fails, start again. Check origin, exact callback, permissions, current account, app configuration and workspace access. A failed or expired refresh may require reconnecting. Remote token rotation and the database commit cannot be made atomic. Disconnect active OAuth credentials before rolling back the migration.

## Execution and security model

Next accepts a same-origin form POST at `/oauth/start/{provider}`. A random HttpOnly SameSite=Lax cookie binds the browser. HTTPS uses Secure and the __Host- prefix. The API binds a separate random state to the browser secret, client, scopes and callback. GitHub uses S256 PKCE. PostgreSQL keeps only the digest, workspace, provider, optional reconnect target and expiry. A matching callback atomically consumes the pending row before exchange, including denial. New starts prune expired rows.

The server exchanges the code against fixed endpoints with redirects disabled, a ten-second deadline per request and bounded responses. It verifies provider identity and requested permissions before saving. The browser returns to Credentials with only a success or failure flag. Access and refresh tokens share one encrypted grant. Credential listings expose provider, account, subject, scopes, expiry and refresh capability.

On use within 60 seconds of expiry, a transaction locks the credential, checks revision and revocation again, reloads the grant and rotates it if still needed. Automatic rotation preserves the user revision. Workers recheck the published node and active lease after resolution. Provider operations retain their existing retry and side-effect policies.

The [provider tests](../packages/oauth/tests), [API and leased worker tests](../tests/integration/github.test.ts) and [browser test](../apps/web/e2e/oauth.spec.ts) use fixtures. Live provider approval and access require separately authorized accounts.
