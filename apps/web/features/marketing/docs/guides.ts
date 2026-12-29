import type { GuideId } from "../../../lib/public-site";

type Section = { heading: string; body: string; sample?: [string, string] };
type Article = {
  summary: string;
  sections: Section[];
  href: string;
  action: string;
};

export const articles: Record<GuideId, Article> = {
  quickstart: {
    summary:
      "Calculate a receipt, test both shipping paths and inspect a published worker run.",
    sections: [
      {
        heading: "Open the starter",
        body: "Open Order fulfillment in the builder. It starts as an unsaved copy with 17 nodes. Select New order to inspect the manual trigger. Choose Test to run all local steps with the default sample. The receipt should total $131.50.",
      },
      {
        heading: "Take the other branch",
        body: "Replace the trigger JSON with this sample. Two items at $25 cost $50. The subtotal falls below $100, so the standard shipping branch adds $7.95. Gift wrap is off. Test again and check for 5795 in totalCents.",
        sample: [
          "Sample order",
          '{ "orderId": "ORD-1043", "unitCents": 2500, "quantity": 2, "giftWrap": false }',
        ],
      },
      {
        heading: "Save, publish and run",
        body: "Save the draft, then choose Publish and confirm the version. Run queues the published graph. Open History, select the run and inspect the Shipping branch and Receipt output. Future edits start a new draft. This example never sends a shipment or takes payment.",
      },
    ],
    href: "/builder?workflow=order-starter",
    action: "Open Order fulfillment",
  },
  expressions: {
    summary:
      "Use an incoming field as a value and keep objects and numbers in their original types.",
    sections: [
      {
        heading: "Create a sample",
        body: "Connect a Manual trigger to Set field and Output. In the trigger, enter a JSON object with a nested order.",
        sample: ["Trigger JSON", '{ "order": { "id": "ORD-42", "units": 3 } }'],
      },
      {
        heading: "Map a number",
        body: "In Set field, name the destination quantity. Choose Expression under Value mode and paste the reference. Test and inspect the output. The new quantity is the number 3.",
        sample: ["Field expression", "{{ $json.order.units }}"],
      },
      {
        heading: "Build a message",
        body: "A standalone reference preserves the source type. Mixing text with references produces a string. Use the preview to check the result. Expressions support a limited grammar, so use a Math node for arithmetic.",
        sample: [
          "Message template",
          "Order {{ $json.order.id }} contains {{ $json.order.units }} items",
        ],
      },
    ],
    href: "/orcause/features",
    action: "Try the field mapper",
  },
  webhooks: {
    summary:
      "Capture a test payload, activate a published version and distinguish a duplicate event.",
    sections: [
      {
        heading: "Set up the trigger",
        body: "With credential storage enabled, create a Webhook secret under Credentials. Keep its value in the sender’s secret store. In a new workflow, switch the manual trigger to Webhook Trigger. Select POST and the saved credential, connect Output and save.",
      },
      {
        heading: "Capture an event",
        body: "Choose Listen for test event and copy the test URL. Set WEBHOOK_URL and WEBHOOK_SECRET in your sender environment. Send this synthetic body, then select Use for previews to inspect it. The test listener captures one sample without executing the workflow.",
        sample: [
          "Test delivery",
          `curl --request POST "$WEBHOOK_URL" \\
  --header "X-Webhook-Secret: $WEBHOOK_SECRET" \\
  --header 'X-Event-Id: order-42' \\
  --header 'Content-Type: application/json' \\
  --data '{"quantity":3,"unitPrice":25}'`,
        ],
      },
      {
        heading: "Activate and verify",
        body: "Publish the workflow and activate its version. Use the Production URL for live deliveries. The default 202 response includes runId and duplicate. Resending the same event ID and payload returns the same run ID. Use a fresh ID for a new order. Add Respond to Webhook to return a custom JSON response.",
      },
    ],
    href: "/orcause/integrations",
    action: "Preview a webhook",
  },
  http: {
    summary:
      "Allow a worker to call one API endpoint and choose what the workflow stores.",
    sections: [
      {
        heading: "Approve a target",
        body: "Configure WORKFLOW_HTTP_TARGETS on both the API and worker. Replace this example with a trusted HTTPS test endpoint you control. Restart the services with the same settings. Each entry approves a specific method, URL and optional credential.",
        sample: [
          "Example target list",
          '[{"method":"POST","url":"https://api.example.test/orders","response":"json"}]',
        ],
      },
      {
        heading: "Map the webhook body",
        body: "Connect Webhook Trigger to HTTP Request and Output. Select POST and the approved endpoint. Use Expression for the body. This standalone reference passes the incoming object through unchanged.",
        sample: ["JSON body", "{{ $json.body }}"],
      },
      {
        heading: "Inspect the response",
        body: "For authenticated targets, configure the approved credential ID and kind on both services and select the matching saved credential. Keep secret values out of the payload. Publish before sending a live event. A successful call returns status, plus body when JSON output is enabled. Only store non-sensitive responses. Automatic retries are disabled for HTTP Request.",
      },
    ],
    href: "/orcause/integrations",
    action: "Inspect a sample response",
  },
  scheduling: {
    summary:
      "Trigger scheduled runs, choose a time zone and resume a suspended workflow.",
    sections: [
      {
        heading: "Choose a schedule",
        body: "Change a Manual trigger to Schedule Trigger, then connect it to Wait and Output. Select a named time zone such as Asia/Karachi. This five-field cron expression runs at 09:00 every weekday in the selected zone. Check the next five occurrences in the inspector.",
        sample: ["Weekday cron", "0 9 * * 1-5"],
      },
      {
        heading: "Test the pause",
        body: "Set Wait to a duration of 10 seconds. Test skips the elapsed delay. Save, publish and choose Run to start one real run without activating the schedule. History shows waiting while the run is suspended. Wait pauses the whole graph, including other ready branches.",
      },
      {
        heading: "Activate the version",
        body: "The scheduler process checks PostgreSQL for due work. Workers resume the saved run at its deadline. Activate the published schedule to start recurring runs. Publishing a new draft leaves the prior schedule active until you switch versions. Deactivate it to stop new occurrences.",
      },
    ],
    href: "/builder?workflow=new",
    action: "Build a scheduled workflow",
  },
  recovery: {
    summary:
      "Route an error, set retry delays and decide when a failed run is safe to resume.",
    sections: [
      {
        heading: "Choose a failure path",
        body: "Connect a Manual trigger containing {} to Math. Add 1 to a missing field named total. Under Error handling, choose Use separate Error output. Connect the normal output to Output and the error port to Stop and Error. Enter a code and message such as ORDER_INVALID and Missing total.",
      },
      {
        heading: "Set a retry budget",
        body: "Set two retries with a one-second initial delay and exponential backoff. The first two failures wait one and two seconds before another attempt. After the third failure, the error branch receives a sanitized error. Test skips the delays. Use a published run to observe them.",
        sample: [
          "Example error output",
          '{ "error": { "code": "NODE_FAILED", "message": "Node execution failed.", "nodeKey": "calc" } }',
        ],
      },
      {
        heading: "Inspect before repeating work",
        body: "History shows each attempt. A failed-node retry can reuse completed outputs for eligible nodes. A rerun starts over and can repeat external effects. HTTP Request supports an error output but has no automatic or failed-node retry. Check the provider before rerunning a workflow.",
      },
    ],
    href: "/orcause/features",
    action: "Compare retry delays",
  },
  api: {
    summary:
      "Start a published manual workflow by version ID and fetch its status using the run ID.",
    sections: [
      {
        heading: "Choose a published version",
        body: "For the local Compose stack, set API_URL to http://127.0.0.1:3001. The local API reference is at /docs on that port. Use the published version UUID for VERSION_ID. In production use the HTTPS API address and supply a write token as a Bearer credential through your client. The examples below use local access.",
      },
      {
        heading: "Start the run",
        body: "Use an existing published manual or schedule version. The manual trigger provides its configured input. A webhook workflow starts from an incoming event instead. Record the returned runId before sending any other commands.",
        sample: [
          "Start a run",
          'curl -X POST "$API_URL/playground/versions/$VERSION_ID/runs"',
        ],
      },
      {
        heading: "Read the result",
        body: "Set RUN_ID to the returned runId. If dispatched is false, the run already exists. Inspect it and use the dispatch endpoint for that same ID if needed. Starting another run can duplicate work.",
        sample: ["Fetch a run", 'curl "$API_URL/playground/runs/$RUN_ID"'],
      },
      {
        heading: "Inspect every step",
        body: "Set WORKFLOW_ID to the workflow UUID. The history endpoint returns step details for this version without executing any nodes again.",
        sample: [
          "Inspect a run",
          'curl "$API_URL/playground/workflows/$WORKFLOW_ID/runs/$RUN_ID"',
        ],
      },
    ],
    href: "/orcause/docs/quickstart",
    action: "Publish a sample version",
  },
  installation: {
    summary:
      "Start a local stack with Docker or rootless Podman and check the API and web app.",
    sections: [
      {
        heading: "Prepare the environment",
        body: "From a fresh repository checkout, copy .env.example to .env. Set a random POSTGRES_PASSWORD. Preserve your existing environment file and database password when reusing a volume. Keep local mode bound to loopback. Use synthetic data while testing.",
      },
      {
        heading: "Run Docker Compose",
        body: "With Docker Compose installed, run the command from the repository root. Choose one container engine. Podman and Docker keep separate volumes.",
        sample: ["Docker startup", "docker compose up -d --build --wait"],
      },
      {
        heading: "Or use rootless Podman",
        body: "On Linux with a systemd user session, install Podman and the Docker Compose v2 CLI plugin. Run the project script to build the images and start services. Add ps to inspect service status.",
        sample: ["Podman startup", "./scripts/podman.sh"],
      },
      {
        heading: "Check the stack",
        body: "Open http://127.0.0.1:3000 in your browser. Check the API with the command below. The default queue setup needs PostgreSQL, Redis and a worker. Scheduled work and durable pauses also require the scheduler.",
        sample: ["API health", "curl http://127.0.0.1:3001/health"],
      },
    ],
    href: "https://github.com/Lexisync-dev/OrCause#readme",
    action: "Open the repository setup guide",
  },
};
