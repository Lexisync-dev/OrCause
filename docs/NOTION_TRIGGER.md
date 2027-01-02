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
