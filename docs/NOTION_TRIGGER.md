# Notion Trigger

## Delivery design

Use the shared trigger registry and event executor. A Notion subscription belongs to the operator's integration. OAuth credentials authorize separate page actions. They cannot verify event deliveries.

| Boundary           | Contract                                                                                                         |
| ------------------ | ---------------------------------------------------------------------------------------------------------------- |
| Subscription setup | Accept one verification token during explicit operator setup. Never use the first request as automatic trust.    |
| Public ingress     | Only POST /webhooks/notion reaches Notion admission. Authenticate the original bytes before decoding event data. |
| Routing            | Match the configured installation, published event and page filter. Ignore unsupported signed events.            |
| Concurrency        | Lock the workflow, reload the active binding, then admit under the subscription lock.                            |
| Retries            | Persist the event ID with the queued run. Ignore changing delivery attempts when comparing normalized inputs.    |
| Dispatch           | The scheduler publishes committed runs. The worker executes the pinned version.                                  |

See [subscription setup](https://developers.notion.com/reference/webhooks) and [event delivery](https://developers.notion.com/reference/webhooks-events-delivery).

## Operator setup

1. Set WORKFLOW_WEBHOOK_BASE_URL to an HTTPS API origin. Forward only POST /webhooks/notion through the public proxy. Preserve the raw JSON bytes and X-Notion-Signature. Keep the workspace and OAuth routes private or on their own origins.
2. Leave NOTION_WEBHOOK_VERIFICATION_TOKEN empty. Set NOTION_WEBHOOK_SETUP_UNTIL to a UTC ISO timestamp five minutes ahead and recreate the API container. Restrict ingress during setup. Create a Notion webhook subscription pointing to the endpoint. Select page.created, page.properties_updated, page.content_updated, page.deleted and page.undeleted as needed.
3. Transfer /tmp/orcause-notion-verification from the API container to a private operator file before expiry. Paste the token into Notion's verification form. Never log it or put it in a workflow. If verification fails, discard the file and recreate the container for a fresh attempt. The API accepts only one file per window, with owner-only access and a best-effort expiry timer.
4. Only after verification succeeds, configure NOTION_WEBHOOK_VERIFICATION_TOKEN privately with that same value. Clear the setup deadline. Set NOTION_WEBHOOK_WORKSPACE_ID, NOTION_WEBHOOK_INTEGRATION_ID and NOTION_WEBHOOK_SUBSCRIPTION_ID to the trusted installation UUIDs. Recreate the API, remove temporary copies and disable setup ingress restrictions for signed deliveries. One installation is supported per API deployment.
5. Open Watch Notion page edits, choose the event, publish and activate. A blank filter matches every shared page in the installation. Enter a page UUID to narrow delivery. An exact ID is rarely useful for page creation. Rebind after changing installations.

The event body includes provider, type and data with pageId (compact UUID) and timestamp (UTC). It omits author and page contents. Page reads still require a separately approved target and credential. Notion can aggregate edits and deliver out of order. Deduplication relies on retained event records. Never treat the timestamp as a sequence number.
