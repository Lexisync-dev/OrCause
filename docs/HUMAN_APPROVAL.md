# Human Approval

Use **Human Approval** to pause a published workflow until a reviewer approves, rejects or misses a deadline. The worker releases its slot while the run waits. The decision resumes the same run.

## Try an order review

1. Import [Human Approval · Release order](examples/human-approval.json) through **Workflows → Import JSON**. It uses a synthetic order and three Output nodes. It never ships an order or contacts a provider.
2. Save, publish and choose **Run**. The approval requires a durable run, so **Test** is unavailable.
3. Open **Execution results** or **History**. You can also leave the builder and follow **Approval required · Review order** in **Notifications** to the execution detail.
4. Check the order ID and amount under **Request input**. Choose **Approve**, optionally add a comment, then select **Confirm approval**. Check that **Release order** ran. Start another run and reject it to reach **Hold order**.
5. To try **Escalate review**, set the deadline to 10 seconds on a draft, publish and run without responding. The example normally allows 15 minutes. Allow a scheduler scan and a free worker for the result to appear.

## Node settings and outputs

The [node definition](../packages/node-definitions/src/flow-control/human-approval.ts) uses kind `humanApproval`. Set a static review question (`prompt`, 1–500 characters) and a whole-number duration (`amount` as a string and `unit` of seconds, minutes, hours or days). The default is 24 hours. The supported range is one second to 30 days. The deadline begins when the worker registers the review, after any debugger hold at that node.

Connect the three ports to separate paths. Only the matching port receives a value.

| Port       | Value sent to the next node                                                      |
| ---------- | -------------------------------------------------------------------------------- |
| `approved` | Original `input`, `decision: "approved"`, `decidedBy`, `decidedAt` and `comment` |
| `rejected` | The same fields with `decision: "rejected"`                                      |
| `timeout`  | Original `input` and `decision: "timeout"`                                       |

Use `{{ $json.input.orderId }}` and `{{ $json.decision }}` downstream. Rejection and expiry are branch outcomes. Connect **Stop and Error** if either should fail the workflow. An omitted comment becomes an empty string. Anyone able to inspect the run can see the question, input and decision record. Keep secrets out of prompts, payloads and comments.

## Who can decide

**Local mode** accepts decisions from anyone with access to the API and records the actor as `local`. Keep this mode private on loopback.

**Production mode** needs a distinct token for each reviewer. The usual write and read tokens cannot decide. Without configured reviewers, pending requests can still time out or be cancelled.

1. Provision an existing user as an `owner` or `editor` in the single workspace. Use the lowercase UUID from `users.id` with a matching `workspace_members` row. The app does not create memberships from tokens.
2. Supply `WORKFLOW_APPROVERS` privately to the API as a JSON array in the following format. Replace both placeholders. Each token must be unique, distinct from the other workflow tokens and contain 32–256 printable non-space ASCII characters. Use a securely generated random value. Restart the API after rotating or removing tokens.

   ```json
   [{ "userId": "<member-uuid>", "token": "<private-reviewer-token>" }]
   ```

3. Use HTTPS. Sign into the web app with Basic username `workflow` and the reviewer token as the password, or send the token as a Bearer credential to the API. A reviewer has workspace-wide read access and may answer **any** pending review in this workspace. The token grants no other workspace writes. There are no per-node assignments, email deliveries or multi-user sessions.

The [access guard](../apps/api/src/common/guards/access.guard.ts) checks [membership](../apps/api/src/common/guards/approval-membership.ts) on authenticated reviewer requests. The [decision service](../apps/api/src/modules/executions/services/approval.service.ts) rechecks and locks the membership in the transaction. Removing the membership or changing its role to viewer blocks further review. Historical decisions retain the recorded actor.

## API and persistence

- `GET /playground/approvals/access` returns `{ "canDecide": true }` for an eligible reviewer.
- `GET /playground/runs/:id` includes `wait.approval` with `id`, `prompt`, `expiresAt` and a nullable `outcome` during an approval wait. `GET /playground/workflows/:workflowId/runs/:runId` includes the review on `nodes[].approval`.
- `POST /playground/runs/:id/approvals/:approvalId` accepts `{"decision":"approved","comment":"Checked order"}` or `{"decision":"rejected"}`. The optional comment allows up to 500 characters. The server supplies the actor and timestamp. A successful HTTP 200 with `{"accepted":true}` means the decision was stored. Wait for worker completion before checking the final output.
- Invalid fields or identifiers return 400, missing or invalid credentials 401, insufficient permissions 403, an unknown run and approval pair 404, and a late, duplicate or cancelled decision 409. Refresh the run after a conflict.

The [migration](../packages/database/src/migrations/1797650000000-human-approvals.ts) creates one request per reached run and node in `workflow_run_approvals`. The first valid answer before the database deadline wins under the run lock. The transaction advances `resume_at`. The existing scheduler dispatches due runs and a leased worker consumes the saved result. Expiry takes the timeout branch even if the scheduler was offline at the deadline. Recovery reuses the original deadline and any recorded answer. Cancellation closes an open review and cannot be reversed by a later answer. A decision accepted before cancellation stays in history. A full rerun gets a fresh request.

Deploy matching API, worker, scheduler and web builds. The API applies migration `1797650000000` at startup. Rollback refuses to drop the table while definitions or review records exist. See the [integration tests](../tests/integration/human-approval.test.ts) and [browser test](../apps/web/e2e/human-approval.spec.ts).
