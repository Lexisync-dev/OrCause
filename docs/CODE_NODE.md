# Code node

Use **Code** under Transformations for a synchronous JavaScript transformation with one incoming value. The example [Calculate order total](examples/code-node.json) is a complete workflow file.

## Try it

1. Build and start matching services with `bun run podman:up`. Check the runner with `bun run podman:ps`. No additional token, port or migration is needed.
2. Import the example in the workflow library. Open **Calculate total** in the expanded editor. Check the example order in Input.
3. Choose **Test through node**. The Output pane should show `totalCents` equal to `1050`. Edit the calculation and test again. The editor parses the source locally for syntax hints. Running a test requires the server. The preview transaction rolls back and leaves no entry in History.
4. Save and publish, then choose **Run**. Inspect the worker's input and output in History. On a workflow with external actions, use an isolated node test with sample input or a pinned predecessor when the whole path cannot be previewed.

## Write a transformation

Write the body of a synchronous function, including its return statement. The default is `return $json;`. CodeMirror offers variable completion with Ctrl+Space. There are no imports, file or network APIs, host globals, timers or credential bindings. Pass only the data you intend the script to read. Source belongs to the saved graph and may appear in exports. Inputs and outputs appear in run history. Keep secrets out of both.

| Run mode                   | Variables                                                              | Result                                                                      |
| -------------------------- | ---------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Once for input (`once`)    | `$json` is the value on the incoming edge                              | One JSON value on `out`. Use an object for an Output node.                  |
| For each item (`each`)     | `$json` is the current value and `$index` is its original source index | One value per item in the original order, with source indexes retained      |
| All items together (`all`) | `$items` is an ordered array of values, also available as `$json`      | Return an array. The new collection receives consecutive indexes from zero. |

For collection modes, connect [Split Out](../packages/items/README.md) or another node that emits a collection. A raw JSON array lacks the required envelope. A single job shares a VM and time budget across all items. One exception fails the whole transformation. The following two scripts can run in sequence on order lines.

**For each item**

```js
return { line: $index, cents: $json.quantity * $json.unitCents };
```

**All items together**

```js
const totalCents = $items.reduce((sum, item) => sum + item.cents, 0);
return [{ totalCents }];
```

## Limits and failures

- The [protocol](../packages/sandbox/src/protocol.ts) accepts up to 16 KiB of UTF-8 source, 256 KiB of serialized input and output each, a maximum depth of 12 and a 384 KiB request envelope. Collections also have a 1,000-item and 256 KiB limit including their metadata. Existing HTTP request limits still apply to the complete graph.
- Each job has a fresh QuickJS context inside a disposable Bun process. Limits are 16 MiB of guest heap, 256 KiB of guest stack, a 1 second VM deadline, a 2.5 second child deadline and a 5 second client timeout. An earlier workflow deadline still applies. Four jobs can run at once per service.
- `CODE_SYNTAX` and `CODE_RUNTIME` report parsing and execution failures without guest exception text. Return finite JSON data. Promises, missing returns and cycles can cause `CODE_OUTPUT`. Check the input and result shapes for `CODE_INPUT`, `CODE_COLLECTION` and `CODE_ARRAY`.
- For `CODE_LIMIT` or `CODE_TIMEOUT`, reduce the work or data size. For `CODE_BUSY`, try again when a slot is available. For `CODE_UNAVAILABLE`, check the service, socket and permissions. A disconnected client or cancelled run can interrupt an active child. The worker checks ongoing ownership every 200 ms while a job is outstanding. The transaction store rejects late commits.
- **Stop** fails the run. **Continue** sends a fixed error object on `out`. **Route** sends it on `error`. The shape is `{ error: { code, message, nodeKey } }`. Code has no automatic retries, retry from a failed Code node or replay of an interrupted attempt. Review an interrupted job and explicitly rerun if appropriate.

## Operate the runner

Compose runs one non-root [runner](../apps/runner/src) with no network, a read-only root filesystem, temporary scratch space and a private Unix socket. The API and worker mount the socket volume read-only. The service receives no database, broker or API credentials. The [client](../packages/sandbox/src/client.ts) has no fallback to host execution. Never expose the socket publicly or mount a container engine socket into this service.

For host-only development use a trusted machine and synthetic data. Host execution lacks the container resource and network restrictions. In one terminal at the repository root, print the new socket path and start the runner.

```sh
export WORKFLOW_RUNNER_SOCKET="$(mktemp -d)/runner.sock"
printf '%s\n' "$WORKFLOW_RUNNER_SOCKET"
bun run runner
```

In a second terminal set `WORKFLOW_RUNNER_SOCKET` to the printed path, export it and run `bun run dev`. Stop each process with Ctrl+C. The same absolute path must be visible to API, worker and runner. Use a short private directory owned by the runner with mode 0700. The socket uses mode 0600. Omitting the variable disables Code execution on the host. Compose supplies its own path.

The private protocol uses `GET /health` and `POST /v1/execute`. The v1 request contains only `version`, `mode`, `source` and `input`. The reply contains either `ok: true` with a JSON `value` or `ok: false` with a known error `code`. The worker and preview API record `sandbox.execute` latency, mode and outcome through the existing logs, spans and metrics. The guest cannot write directly to telemetry.

Run `bun run --cwd apps/runner test` for isolation checks. After a production web build, `bun run --cwd apps/web test:e2e code-node.spec.ts` uses temporary services and tests the editor, worker, collection modes, error routing, deadlines and cancellation. This design targets the existing single workspace. Independent isolation review and per-tenant quotas remain prerequisites to assess before opening execution to unrelated tenants.
