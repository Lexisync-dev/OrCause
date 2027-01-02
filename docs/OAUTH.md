# Connect GitHub, Slack, Google, Microsoft and Notion with OAuth

OAuth grants workspace workflows access to a provider account. Workspace login stays separate. Existing [GitHub personal tokens](GITHUB.md) and [Slack bot tokens](SLACK.md) still work.

## Configure the deployment

1. Set the existing WORKFLOW_CREDENTIAL_KEYS keyring consistently on the API, scheduler and worker. Keep old keys until rewrapping is complete. Apply migration OAuth1797680000000 through normal API startup before starting workers.
2. Set OAUTH_WEB_ORIGIN on web, API, scheduler and worker to the exact browser origin, such as `https://work.example`. Omit a trailing slash, path, query or fragment. For GitHub, Google and Notion, WORKFLOW_ENV=local also accepts HTTP on localhost or 127.0.0.1. Use the same hostname throughout.
3. Register the app and exact callback below. Supply Notion and Slack settings to API and worker, [Microsoft settings](MICROSOFT_OAUTH.md) to the API and Google and GitHub settings to API, worker and scheduler. Compose maps the variables from [.env.example](../.env.example). Keep populated files private. Recreate affected services after configuration changes.
4. Keep the workspace access controls enabled on HTTPS deployments. Preserve request origin, cookies and workspace authorization at the proxy. Exclude callback query strings, cookies, authorization headers and OAuth request bodies from access logs and tracing. The browser must return to the same authenticated workspace.

| Provider                                                                                                  | Callback example                             | Server configuration                                                                                                                                                                                 |
| --------------------------------------------------------------------------------------------------------- | -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Google web client](https://developers.google.com/identity/protocols/oauth2/web-server)                   | `https://work.example/oauth/callback/google` | OAUTH_GOOGLE_CLIENT_ID and OAUTH_GOOGLE_CLIENT_SECRET. Default consent asks for openid and email. See [service consent](GOOGLE_ACTIONS.md).                                                          |
| [GitHub OAuth App](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps) | `https://work.example/oauth/callback/github` | OAUTH_GITHUB_CLIENT_ID and OAUTH_GITHUB_CLIENT_SECRET. OAUTH_GITHUB_SCOPE defaults to public_repo. Use repo only when private repository access is required.                                         |
| [Slack app](https://docs.slack.dev/authentication/installing-with-oauth/)                                 | `https://work.example/oauth/callback/slack`  | OAUTH_SLACK_CLIENT_ID and OAUTH_SLACK_CLIENT_SECRET. Add bot scopes chat:write and channels:read. Set OAUTH_SLACK_PRIVATE=true and add groups:read for private channel discovery. HTTPS is required. |

Use Slack's confidential server installation flow for a workspace bot. Leave the [public-client PKCE option](https://docs.slack.dev/authentication/using-pkce/) off. [Slack token rotation](https://docs.slack.dev/authentication/using-token-rotation/) is supported when the provider issues refresh tokens.

## Provider-specific callbacks for local development

Keep `OAUTH_WEB_ORIGIN=http://127.0.0.1:3000`. The web origin determines where you start consent and which browser holds the HttpOnly cookie. Optional settings `OAUTH_GITHUB_REDIRECT_URI`, `OAUTH_GOOGLE_REDIRECT_URI`, `OAUTH_MICROSOFT_REDIRECT_URI`, `OAUTH_NOTION_REDIRECT_URI` and `OAUTH_SLACK_REDIRECT_URI` select the exact callback used for consent and token exchange. A separate origin requires HTTPS and the exact provider path. Blank values retain the original callback. Restart pending authorizations after changing settings.

For the dedicated orCause development relay, use the same browser on the machine running Podman. Register these exact URLs with the respective providers and set them on the API and workers.

```dotenv
OAUTH_MICROSOFT_REDIRECT_URI=https://oauth.lexisync.work/oauth/callback/microsoft
OAUTH_NOTION_REDIRECT_URI=https://oauth.lexisync.work/oauth/callback/notion
OAUTH_SLACK_REDIRECT_URI=https://oauth.lexisync.work/oauth/callback/slack
```

1. Install Bun and cloudflared and run `cloudflared tunnel login` for the zone. Keep the account certificate and tunnel credentials outside the repository.
2. Run `sh scripts/oauth-tunnel.sh setup` as the desktop user. This provisions the named tunnel, user services and DNS route without overwriting an existing DNS record. See [Cloudflare local tunnel setup](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/do-more-with-tunnels/local-management/create-local-tunnel/). The services start with the user session. Keep this machine online for callbacks.
3. Confirm `systemctl --user is-active orcause-oauth-relay orcause-oauth-tunnel`. The public root should return 404. A GET on each callback path with no state should return 400. Recreate the affected Podman containers with the new settings and start a fresh connection in Credentials.
4. The [restricted tunnel](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/do-more-with-tunnels/local-management/configuration-file/) reaches a dedicated service on 127.0.0.1:18742. It redirects the browser to the fixed local callback with only state and a code or denial. The local app checks the cookie and consumes the state. No workspace or API routes are served. Treat callback queries as sensitive at the Cloudflare edge and exclude them from logs. Never point this tunnel at port 3000 or 3001.
5. To stop, run `systemctl --user disable --now orcause-oauth-tunnel orcause-oauth-relay`. Remove the redirect overrides and recreate affected services. DNS and the named tunnel remain until explicitly deleted.

## Notion account setup

1. Register a [public Notion connection](https://developers.notion.com/guides/authorization/overview) with the exact callback `https://work.example/oauth/callback/notion`. Replace the origin with your configured web origin. Request Read content. Enable Insert content only if workflows need to append paragraphs.
2. Configure matching settings on the API and workers. Use server secret storage for `OAUTH_NOTION_CLIENT_ID` and `OAUTH_NOTION_CLIENT_SECRET`. Set `OAUTH_NOTION_TARGET` to one existing profile ID, for example `notes` in [WORKFLOW_NOTION_TARGETS](CONNECTORS.md#notion-actions). This is a deployment-wide choice for new OAuth connections. Missing or invalid profiles hide the connect button. Keep the profile ID stable. Changing it disables access for old grants until the original configuration is restored.
3. Apply `NotionOAuth1797840000000` with the normal API migrations. Open **Credentials → Connect Notion**, select a workspace and share the approved pages. The client receives a browser-bound redirect. The API exchanges the code and compares the returned workspace and bot with [the authenticated bot](https://developers.notion.com/reference/get-self).
4. **Test connection** checks the account identity. Publish and run **Get page** on an approved page to confirm actual access. A shared page must also appear in the server profile. Append requires both Insert content and `allowAppend: true`. Reselect all required pages on reconnect. Notion can change page grants independently.
5. Reconnect requires the same workspace, bot and target. If a token has an expiry, the normal renewal window applies and refresh requires a replacement token pair for the same identity. Without an expiry, reconnect if access stops working. Disconnect removes local access. Review the installation separately in Notion before removing it remotely.

Internal integration tokens still work. A pending Notion authorization or any stored Notion OAuth grant, including a revoked record, prevents migration rollback. Manual credentials alone do not block this migration's rollback.

## Google account setup

1. Apply migration `GoogleOAuth1797720000000` with API startup. Configure a Google Web application client, its consent screen and any test users. For local development on the existing origin, register `http://127.0.0.1:3000/oauth/callback/google` exactly. Set OAUTH_WEB_ORIGIN to `http://127.0.0.1:3000`.
2. Set the two server settings above using secret storage and recreate the API, worker and scheduler. Do not put the secret in the browser. Leave the settings blank to disable new connections.
3. In Credentials, select the needed [Google permissions](GOOGLE_ACTIONS.md#additional-opt-in-permissions) or leave all unchecked under Google OAuth. Choose Connect Google and review consent. The flow uses a browser-bound state, S256 proof, offline access and explicit consent. It requires a refresh token and [verified account identity](https://developers.google.com/identity/openid-connect/openid-connect). With no services selected you grant identity only. See [Google workflow actions](GOOGLE_ACTIONS.md) for shared grants and upgrades.
4. Test connection verifies the saved subject and refreshes expiring grants as needed. Reconnect with the same account if access expires or was removed. Revocation clears local encrypted grant material. To withdraw access at Google, also remove the authorization in the Google account. Existing Google credential records, including revoked ones, and pending Google grants block migration rollback.

## Verify and operate

- Open Credentials. Only configured providers with a usable keyring appear. Review requested scopes, connect and consent. A second start for the same provider in this browser replaces the pending browser binding. Return within ten minutes.
- Review granted scopes and use **Test connection**. For GitHub, run the read-only open issues template against an approved repository. For Slack, invite the bot to an approved test channel before sending a message. Checking identity alone does not establish resource permissions.
- **Reconnect** preserves references and requires the same Google subject, GitHub user ID or Slack team and bot IDs. Concurrent edits invalidate the attempt. To switch identities, create a separate credential and update affected drafts.
- **Disconnect account** lists affected workflows and erases the local encrypted grant. Existing in-flight requests can complete. Remove the grant at GitHub or uninstall the Slack app separately if needed. Check other users of the installation before doing that. Removing server configuration alone does not revoke saved tokens.
- If a callback fails, start again. Check origin, exact callback, permissions, current account, app configuration and workspace access. A failed or expired refresh may require reconnecting. Remote token rotation and the database commit cannot be made atomic. Disconnect active OAuth credentials before rolling back the migration.

## Execution and security model

Next accepts a same-origin form POST at `/oauth/start/{provider}`. A random HttpOnly SameSite=Lax cookie binds the browser. HTTPS uses Secure and the __Host- prefix. The API binds a separate random state to the browser secret, client, scopes and callback. Google, Microsoft and GitHub use S256 PKCE. PostgreSQL keeps only the digest, workspace, provider, optional reconnect target and expiry. A matching callback atomically consumes the pending row before exchange, including denial. New starts prune expired rows.

The server exchanges the code against fixed endpoints with redirects disabled, a ten-second deadline per request and bounded responses. It verifies provider identity and requested permissions before saving. The browser returns to Credentials with only a success or failure flag. Access and refresh tokens share one encrypted grant. Credential listings expose provider, account, subject, scopes, expiry and refresh capability.

On use within 60 seconds of expiry, a transaction locks the credential, checks revision and revocation again, reloads the grant and rotates it if still needed. Automatic rotation preserves the user revision. Workers recheck the published node and active lease after resolution. Provider operations retain their existing retry and side-effect policies.

The [provider tests](../packages/oauth/tests), [API and leased worker tests](../tests/integration/github.test.ts) and [browser test](../apps/web/e2e/oauth.spec.ts) use fixtures. Live provider approval and access require separately authorized accounts.

## Connection lifecycle and API

For an existing Google credential, POST `/playground/credentials/oauth/start` with the normal browser proof, provider and origin, plus `reconnect: { credentialId, revision }`, `incremental: true` and the desired service additions. The vault merges the stored Google service permissions with the selection. The web route keeps the effective services returned by the API in the browser binding for the callback. The flag applies only to Google reconnects. A normal reconnect must preserve existing access. No database migration or new environment variable is required for Phase 41.

The browser checks the exact authorization origin and path against the provider catalog. The callback must match the stored identity and maintain existing permissions. Successful reconnect and local disconnect invalidate pending attempts for that credential. Start over after a concurrent change.

**Test connection** sends `POST /playground/credentials/oauth/:id/health` with `{ "revision": 1 }` using the listed revision. The non-cacheable response contains only `status` and an ISO timestamp `checkedAt`. A stale revision requires a new listing.

| Status      | Meaning and action                                                                                                  |
| ----------- | ------------------------------------------------------------------------------------------------------------------- |
| connected   | The provider confirmed the account identity. Verify resource access separately.                                     |
| reconnect   | The nonrenewable grant expired or the identity differs. Reconnect the original account.                             |
| revoked     | Local access has been removed.                                                                                      |
| unavailable | Verification could not complete. Check provider availability and server settings, retry and reconnect if necessary. |

The check can refresh an expiring token. Rotation requires equivalent permissions in both directions. GitHub `repo` covers `public_repo`. A rotating Slack grant requires a new refresh token. A nonrenewable access token remains usable until expiry. See [Slack rotation](https://docs.slack.dev/authentication/using-token-rotation/), [Google web authorization](https://developers.google.com/identity/protocols/oauth2/web-server) and [OAuth security guidance](https://www.rfc-editor.org/rfc/rfc9700.html).

Before rollout, use approved staging accounts to verify identity, add a single Google service, confirm existing access survives reconnect and test local disconnect on a disposable credential. Avoid using a shared installation for remote revocation tests.
