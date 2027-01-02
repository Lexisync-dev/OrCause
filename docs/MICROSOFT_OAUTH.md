# Microsoft connections

Register a confidential Web application supporting work, school and personal Microsoft accounts. Configure its exact HTTPS Web redirect as /oauth/callback/microsoft on the OAuth origin. Set OAUTH_MICROSOFT_REDIRECT_URI, OAUTH_MICROSOFT_CLIENT_ID and OAUTH_MICROSOFT_CLIENT_SECRET on the relevant services. Keep the secret server-side. See [authorization code flow](https://learn.microsoft.com/en-us/entra/identity-platform/v2-oauth2-auth-code-flow) and [Graph profile](https://learn.microsoft.com/en-us/graph/api/user-get?view=graph-rest-1.0).

Connect in Credentials. This first grant requests User.Read and offline_access. The connection supports profile verification, health checks, refresh, reconnect and revocation. No mail, calendar or file access is requested. It cannot be used as a generic bearer token. A new provider migration accepts only OAuth-backed Microsoft records. Existing Microsoft records or pending authorizations block rollback.
