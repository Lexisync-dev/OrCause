# Google workflow actions

Start with [Google OAuth](OAUTH.md). Enable the relevant API in the Google Cloud project. Use the same Google web client, origin and credential keyring on API and worker. Existing deployments must recreate both services. No additional migration follows GoogleOAuth1797720000000.

## One connection for multiple services

1. In **Credentials → Google OAuth**, check Gmail and Google Sheets, then choose **Connect Google**. Leave both unchecked for verified identity only. Select just one to limit access.
2. Approve all selected permissions with the intended account. Select the resulting credential in both nodes. The builder only offers connections with the required permission.
3. To add access to a saved connection, choose **Manage Google access**, select the extra service and choose **Reconnect Google** with the same account. Existing permissions stay selected. The credential ID stays stable and its revision advances on success. Denying consent, approving only part of the request or changing accounts leaves the saved record untouched.
4. To reduce access, create a narrower connection and migrate affected workflows before disconnecting the old one. Disconnecting a shared credential affects every workflow using it. Separate existing credentials remain independent and are never merged automatically.

Deploy the web app, API and worker together before enabling combined grants. Older workers cannot reliably renew them. Test on a dedicated account with a disposable spreadsheet and approved recipient. **Test connection** verifies identity only.

## Gmail Send Email

Enable the Gmail API and select **Gmail** (`service=gmail`, `gmail.send`). Add Gmail Send Email after a trigger. Select a Gmail account, one plain email address and a single-line subject (up to 180 characters). Enter a fixed message or use an expression like `{{ $json.message }}` resolving to a nonempty string of up to 16,000 characters. Save and publish.

The worker sends [one UTF-8 plain text email](https://developers.google.com/workspace/gmail/api/guides/sending) as the connected account. The output port returns only `id` and `threadId`. The node does not read mail, support HTML, attachments or choose a different sender. The subject, destination and fixed message are workflow configuration. Keep sensitive content out of shared exports.

## Google Sheets

Enable the Sheets API and select **Google Sheets** (`service=sheets`, `https://www.googleapis.com/auth/spreadsheets`). This connection requests read and write access to spreadsheets the account can access, even when using Read range. Use a dedicated account with access only to the intended files. No Google Drive scope or file picker is used.

Add Google Sheets after a trigger. Select the account. Paste just the spreadsheet ID between `/d/` and `/edit` in the URL, enter the sheet tab name without quotes and specify a bounded A1 range such as `A1:D100`. Sheet names are quoted automatically.

| Operation                                                                                                       | Behavior                                                                                                    | Output under `out`                            |
| --------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| [Read range](https://developers.google.com/workspace/sheets/api/reference/rest/v4/spreadsheets.values/get)      | Fetch unformatted row values. Dates can be numbers. Empty trailing cells can be absent.                     | `range`, `rows`, `rowCount`                   |
| [Append rows](https://developers.google.com/workspace/sheets/api/reference/rest/v4/spreadsheets.values/append)  | Find the logical table in the range and insert rows after it. The destination can extend beyond that range. | `updatedRange`, `updatedRows`, `updatedCells` |
| [Update range](https://developers.google.com/workspace/sheets/api/reference/rest/v4/spreadsheets.values/update) | Write from the top left, replacing supplied cells.                                                          | Same receipt as Append rows                   |

Writes accept a JSON matrix like `[["ORD-42",15,true]]` or an expression returning rows such as `{{ $json.rows }}`. Strings, finite numbers and booleans are accepted. Formula-like strings stay literal. Use a range large enough for the supplied matrix. Limits are 100 columns, 1,000 rows, 5,000 cells and 60,000 bytes of JSON row data. Read results enter execution history. Avoid selecting sensitive columns.

## Execution guarantees

Publication requires a matching active grant. Workers recheck the pinned node, credential scope, revision and lease. Each operation uses a fixed API endpoint, a bounded response and a ten-second transport timeout. The shared queue limiter caps each account at 30 requests per minute per action. This local policy cannot guarantee external quota availability.

Preview, automatic retry and replay are disabled for external writes. A timeout can occur after the provider accepted the request. Verify the destination before manually retrying or rerunning. Revoking a credential prevents subsequent use but cannot withdraw an accepted request.

The Google integration tests in `tests/integration/google.test.ts` substitute provider responses and use a disposable PostgreSQL database. Never use live credentials in these tests.

## Additional opt-in permissions

Google Drive uses drive.file for files created by or opened with the app. Gmail metadata reads message metadata without access to bodies or attachments. Calendar uses calendar.readonly for future read operations. Each permission is independent of Gmail send and spreadsheet access. Existing grants stay unchanged until the account owner opts in. The Gmail metadata scope is restricted and may require Google verification for public distribution.

See [Drive permissions](https://developers.google.com/workspace/drive/api/guides/api-specific-auth), [Gmail permissions](https://developers.google.com/workspace/gmail/api/auth/scopes) and [Calendar permissions](https://developers.google.com/workspace/calendar/api/auth).

## Google Drive action

Enable the Drive API and grant Drive access. Search lists up to 50 matching app-accessible files, newest modification first. Upload text or pass a file object from Download via an expression. Download accepts blob IDs and returns a name based on the ID, MIME type, byte size and canonical base64. Rename updates the name only. Native Docs export and large files are unsupported. Inline files up to 24 KiB become visible in run history, so keep private secrets out of file contents. Verify the destination before repeating a write with an uncertain outcome.

## Google Drive Trigger

Choose a Drive-enabled connection and publish. Activate under trigger settings. The first successful scheduler check saves a [start token](https://developers.google.com/workspace/drive/api/reference/rest/v3/changes/getStartPageToken). Subsequent checks read the [changes feed](https://developers.google.com/workspace/drive/api/reference/rest/v3/changes/list) in batches of 50. Only files visible to drive.file are included. Removed and trashed files are skipped. Equal creation and modification times classify a file as new, otherwise it is modified. This is a snapshot heuristic. A file edited immediately after creation may only appear as modified. File ID and version identify the event.

Polls normally run every minute. The scheduler checks permission, revision and lease before committing the cursor and runs together. Trigger settings show failures. Reauthorization must preserve the same account. If a checkpoint expires, deactivate and activate to establish a new baseline after reconciling any missed changes.

## Gmail Trigger

Select Gmail metadata in the connection dialog. Gmail Send alone cannot start triggers. Activation starts with the current [profile history ID](https://developers.google.com/workspace/gmail/api/reference/rest/v1/users/getProfile). The scheduler polls [message additions](https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.history/list) filtered to INBOX. Each event includes messageId and threadId. No email bodies, subjects or attachments are requested. An expired history ID requires manual reactivation and reconciliation.

## Google Sheets Trigger

Choose a Sheets-enabled account, spreadsheet ID, tab name and bounded A1 range such as A2:D51. Exclude headers. The scheduler compares [unformatted rows](https://developers.google.com/workspace/sheets/api/reference/rest/v4/spreadsheets.values/get) against a checkpoint containing row fingerprints. Up to 50 rows and 60 KB of values fit one scan. New row means an empty position became populated. Row updated means a populated position changed. Clearing a row resets its position without emitting an event. Sorting or inserting rows can produce multiple updates. Intermediate edits between scans are not recorded.

Events include spreadsheetId, sheet, rowNumber and values. A new activation starts a fresh baseline. Provide OAUTH_GOOGLE_CLIENT_ID and OAUTH_GOOGLE_CLIENT_SECRET to the scheduler for all three Google triggers so it can renew expiring grants.
