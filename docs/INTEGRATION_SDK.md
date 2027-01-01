# Integration SDK

Use [@workflow/sdk](../packages/sdk/src/index.ts) for trusted, reviewed integrations compiled with the application. The package is private to this Bun workspace. Its metadata and validation functions can run in the browser. Worker implementations live in [@workflow/nodes](../packages/nodes/src). Workflow authors cannot install packages, grant network access or upload executors through a workflow.

## Database capability

The [PostgreSQL](POSTGRES.md), [MySQL](MYSQL.md) and [MongoDB](MONGODB.md) actions declare `database` as `postgres`, `mysql` and `mongodb` respectively. Each declares one matching credential and uses the host-provided database client. External drivers live in `@workflow/database-adapters`. The worker binds the validated operation to a leased credential. The integration receives neither a driver nor a password. Keep HTTP permissions, preview execution, automatic retries and replay disabled for this capability.

## Try the scaffold

From the repository root, install the locked dependencies, create an example and run its generated test.

```sh
bun install --frozen-lockfile
bun run integration:new sample-message
bun test packages/nodes/src/integrations/sample-message
bun run --cwd packages/nodes typecheck
```

The [CLI](../scripts/integration-new.mjs) takes one kebab-case name. It creates a new directory with a definition, a server adapter and a mock test. It refuses an existing directory and leaves both registries untouched. The example transforms a string without contacting any provider. Its kind is `sampleMessage`.

## Define the contract

```ts
import { defineNode } from "@workflow/sdk";

export const sampleMessage = defineNode({
  type: "sampleMessage",
  name: "Sample message",
  version: 1,
  ports: ["out"],
  properties: [
    {
      key: "message",
      label: "Message",
      type: "string",
      default: "",
      required: true,
    },
    { key: "count", label: "Count", type: "integer", default: "1" },
  ],
});
```

Keep this module free of server imports. The SDK supports stable identifiers including namespaced types. The application uses a closed set of reviewed kinds. Settings in saved graphs remain strings. Execution receives typed string, select and non-negative safe integer parameters. A select infers its option keys. Hidden fields keep their editor values but execute with their declared defaults. Use `when: { key: "method", values: ["POST"] }` for a conditional field and `help` for short instructions. An expression field references its selector through `expressionMode`. The host evaluates expressions and mapping plans before passing resolved data to the integration.

## Implement and test

In the executor module, import the definition and bind it to an implementation. In this example the local definition is exported from `./definition`.

```ts
import { implementNode, testNode } from "@workflow/sdk";
import { sampleMessage } from "./definition";

export const integration = implementNode(sampleMessage, ({ params }) => ({
  out: { message: params.message, count: params.count },
}));

const { output, calls } = await testNode(integration, {
  config: { message: "Hello", count: "2" },
});
```

Keep the `testNode` call in the test file. Expect `output.out` to equal `{ message: "Hello", count: 2 }` and `calls` to be empty. The fixture passes an isolated input as both `input` and the first incoming value. It can accept an abort signal and one synthetic HTTP response such as `{ status: 200, body: { ok: true } }`. Missing or unsuccessful mock responses fail. The mock records request bodies without calling the worker client. It does not simulate database ownership, expressions, network policy or sandbox arbitrary code.

A worker adapter calls `integration.run(ctx, ctx.config)` for simple nodes. The SDK passes only execution identifiers, input, incoming values, attempt, signal, parsed params and any granted HTTP client. The adapter chooses the primary input. [Limit](../packages/nodes/src/transformations/limit/execute.ts) takes its incoming collection. [Split Out](../packages/nodes/src/transformations/split-out/execute.ts) accepts an object or a resolved array. Return JSON on every declared port. This first adapter targets fixed outputs. Keep the existing specialized interfaces for conditional branches, triggers, checkpoints and dynamic ports.

## Register a reviewed node

1. Follow [Adding a node](development/README.md#adding-a-node) for shared kinds, ports, builder icons, palette and API contracts. Move the generated definition into [node-definitions](../packages/node-definitions/src), give it a distinct export, and change the server import to the package's public entry point.
2. Use `integrationDefinition` to project the schema into form controls, defaults, category, color, hint and optional domain validation. Follow the [Limit definition](../packages/node-definitions/src/transformations/limit.ts). Register it in the [browser catalog](../packages/node-definitions/src/core/registry.ts). Verify that catalog defaults and editable fields match. Test both incomplete drafts and publish-time validation.
3. Add the adapter to the [server registry](../packages/nodes/src/registry.ts). Start with `[execute]`. Review `"preview"`, `"retry"` and `"replay"` independently. Database rollback cannot undo a remote operation. Automatic in-run retries remain subject to [error policy](../packages/errors/src/index.ts).
4. Run `bun run check:boundaries`, SDK, node and form tests, then the [verification matrix](PROJECT_CONTEXT.md#verification-matrix). Exercise a real worker with disposable services and synthetic data. The [browser fixture](../apps/web/e2e/integration-sdk.spec.ts) covers save, publication and execution across old and new settings.

## Versions

The definition version is independent of the workflow's published version. Newly created and replaced SDK tiles use `initialConfig(kind)` and include a canonical positive decimal string in `config.definitionVersion`. The catalog exposes `version` and `versioned` separately from editable defaults. The existing JSONB column stores this pin. Existing graphs are never rewritten. A missing pin always resolves to v1, even if another version is the authoring default. Invalid or unavailable pins fail closed.

When adding v2, keep the v1 schema in the catalog's version registry. Register the new definition for authoring. Keep both worker implementations and resolve against the saved config before calling the selected adapter.

```ts
const versions = createRegistry([v1, v2]);
const selected = versions.resolve(kind, ctx.config);
return selected.run(ctx, ctx.config);
```

See the [two-version fixture](../packages/sdk/tests/version.test.mjs). All shipped kinds currently have only v1. Before changing fields or ports, also teach editor and graph readers to display the old schema, test inactive branches, retry and replay, and offer migration on a new draft only. Keep permissions conservative across every supported version.

## HTTP and credentials

[HTTP Request](../packages/node-definitions/src/integrations/http-request.ts) declares bearer and API-key metadata through `defineCredential`. An integration can require authentication, explicitly allow both modes, or declare anonymous HTTP. Omitting `http` grants no client. Configure approved targets through the [HTTP setup guide](../packages/nodes/readme.md#configure-an-endpoint). Keep secrets in the credential store. Store only the credential ID in graph configuration.

Review [permissions](../packages/nodes/src/integrations/permissions.ts) and bind the [leased access adapter](../packages/orchestrator/src/http-request.ts) under the correct node kind. Publication and execution require an exact deployed method, URL and credential ID. The worker verifies the published node, workspace, lease, credential kind and revocation before using a secret. The SDK receives a single-use `http.request(body?)` capability. The [host transport](../packages/nodes/src/integrations/http-client.ts) handles authentication, aborts, a ten-second deadline, no redirects, 64 KiB payload limits and filtered JSON responses. Only trusted targets should return JSON. Deliberately transformed credentials or other sensitive provider data cannot be reliably detected.

An approved target can set `requestsPerMinute` to an integer from 1 to 10000. Queue workers share a rolling minute for each method, URL and credential ID. [Blocked admissions](RATE_LIMITS.md) suspend before opening an attempt. In-process targets still use local counters. The SDK remains a typed interface for trusted code.

## OAuth action declarations

Set `oauthAction` on a credential definition to a reviewed key in [oauthActions](../packages/types/src/oauth.ts). The current keys are `github`, `slackSend`, `gmailSend`, `googleSheets` and `notion`. Match the credential kind to the provider. The SDK checks the declaration, publication checks the selected credential and execution checks access again. Manual GitHub and Slack tokens remain supported. Google actions require a scoped OAuth grant. Notion uses its matching connector transport with a server-approved target for both manual tokens and OAuth grants. Generic authenticated HTTP cannot use this action.

For a new provider, define browser-safe metadata and per-action scopes in the shared registry. Keep exchange, refresh and identity checks on the server. Add tests for wrong providers, missing permissions and reauthorization before registering a node. See [connection lifecycle](OAUTH.md#connection-lifecycle-and-api).
