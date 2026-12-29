# Execute Sub-workflow

Use **Execute Sub-workflow** to call a published workflow from another workflow. A parent pins one published child version. Publishing another child version leaves the parent unchanged.

## Try a call

1. Create a child with **Manual trigger → Output**. Save and publish it.
2. In a second workflow, connect **Manual trigger → Execute Sub-workflow → Output**. Give the trigger a sample object such as `{"amount":42}`.
3. Choose the child's **Published version**. The picker shows the name, version number and abbreviated version ID. Save and publish the parent.
4. Choose **Run**. The child receives the incoming object instead of its saved manual sample. Draft tests cannot start children. Child nodes can produce real external effects.
5. Open the parent in **Executions**. Expand the call step and follow **Sub-workflow run** to see the child's attempts and data. The child identifies its caller.

The call's `out` value is the child's complete result, keyed by terminal node ID and then port. For a child whose output node ID is `receipt`, the downstream input is `{"receipt":{"out":{"amount":42}}}`. Use `{{ $json.receipt.out.amount }}` in a downstream expression. Shape the input before the call and select the returned fields afterward. An inactive branch never starts a child.

## Pinning and limits

- The [node](../packages/node-definitions/src/flow-control/sub-workflow.ts) has kind `subWorkflow` and string setting `config.versionId`. Use the full UUID from `GET /playground/sub-workflows`. A missing selection is allowed in a draft. Portable exports and workspace templates clear the pin. Reselect it after import.
- [Publication](../apps/api/src/modules/workflows/services/workflow-publication.service.ts) checks the entire call tree, including inactive branches. Targets must be published, unarchived manual workflows in the same workspace. A workflow cannot recur on its own path, even through an earlier version. The root can have four nested child levels and at most 32 call sites across the expanded tree. Separate branches may call the same version.
- At execution, the [store](../packages/database/src/repositories/sub-workflow.repository.ts) checks the pin, workspace, availability, ancestry and depth again before starting a new child. Archiving a target prevents future calls. A missing or unavailable target fails the call. There is no fallback to the latest version.
- Each call accepts a JSON object of at most 256 KiB encoded as UTF-8, with the manual trigger's 12-level nesting limit. Pass arrays inside an object.

## Execution and failure

The worker creates a queued child and suspends the parent under one database transaction. The parent releases its lease and worker slot. In queue mode the scheduler scans for queued children and parents with finished children roughly every five seconds, in batches of up to 100 each. A call may span two scans. The in-process runner performs its own scan. A child waiting on a timer keeps the parent suspended.

On resume the worker restores completed steps and reads the existing child result. A unique parent run and node key prevent a second child on duplicate delivery or lease takeover. The call attempt measures result handling. Total run time includes the wait. A deliberate rerun creates a new parent and can repeat external effects.

Cancelling a parent cancels its active descendants in the same transaction. A completed child stays completed. Cancelling just the child, or failing it, fails the call. The caller can stop, continue or route a sanitized error. Automatic retries and retry from the failed call are disabled. Child failures skip Error Trigger dispatch. An unhandled failure at the root remains eligible for its own handler. Cancellation cannot undo a request already sent.

## Deployment and checks

Deploy the API, scheduler, workers and web together. API startup applies [migration 1797630000000](../packages/database/src/migrations/1797630000000-sub-workflows.ts). Start the updated scheduler and workers after migration. Keep the scheduler running in queue mode. Downgrade refuses to discard child history or definitions.

See the [API shape](../apps/api/README.md#execute-sub-workflow), [integration tests](../tests/integration/sub-workflow.test.ts) and [browser test](../apps/web/e2e/sub-workflow.spec.ts). After building the web app, run `WORKER_CONCURRENCY=1 bun run --cwd apps/web test:e2e sub-workflow.spec.ts` with the repository's browser prerequisites and disposable container runtime.
