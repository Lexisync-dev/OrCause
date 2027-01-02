# OAuth refinement audit

Baseline at `edeebc3`, 2027-01-02. This audit covers workflow connections only. Workspace authentication is separate.

| Boundary              | Baseline                                                                                                          | Required regression coverage                                                      |
| --------------------- | ----------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Provider registration | Server registry plus independent browser redirect checks and repeated provider identifiers                        | Keep secrets server-only and validate exact authorization endpoints               |
| Consent               | Gmail and Sheets selection exists. Scope URLs and service names recur across packages                             | One shared catalog, explicit additions and no implicit loss of prior access       |
| Callback              | State bound to client, provider, origin, scopes and browser proof. Single-use database record with ten-minute TTL | Denial, expiry, wrong service, stale revision and identity change                 |
| Rotation              | Encrypted grants, row lock, second read and lease check. Non-Google refresh can silently change permissions       | Reject unexpected changes and keep omitted scopes and valid refresh tokens        |
| Health                | Provider-specific test actions. No common identity check across OAuth accounts                                    | Distinguish unavailable, revoked and mismatched accounts without exposing tokens  |
| Lifecycle             | Local revocation clears ciphertext. Pending reconnect can still reach exchange                                    | Invalidate pending reconnects and retain final transactional checks               |
| SDK                   | Credential kinds describe token type. Google access checks live outside the SDK                                   | Declare and enforce per-action requirements without giving extensions credentials |
| Credentials page      | Provider options, consent and connected account rows are split across controls                                    | Preserve existing connections, make granted permissions and recovery visible      |

Keep OAuth metadata and encryption formats compatible. Existing GitHub personal access tokens and Slack bot tokens remain valid. Local disconnect must never silently uninstall a shared provider app. Use synthetic responses, disposable databases and denied-consent browser flows. The baseline OAuth unit suite passed 12 tests.
