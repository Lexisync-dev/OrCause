import type {
  PlaygroundResult,
  RateLimitWait,
  RunLineage,
} from "@workflow/contracts";
import {
  NodeAttemptEntity,
  reusedAttempts,
  WorkflowRunApprovalEntity,
  WorkflowRunCallbackEntity,
  WorkflowRunEntity,
} from "@workflow/database";
import { type EntityManager, In } from "typeorm";
import { webhookBaseUrl } from "../webhooks/webhooks.provider";
import { RunTransitionsService } from "./services/run-transitions.service";

export function approvalReview(row: WorkflowRunApprovalEntity) {
  return {
    id: row.id,
    prompt: row.prompt,
    expiresAt: row.expiresAt.toISOString(),
    outcome: row.outcome(),
  };
}

// Batched metadata only. The POST body belongs to the committed node output.
export async function waitingCheckpoints(
  manager: EntityManager,
  runs: WorkflowRunEntity[],
) {
  const ids = runs
    .filter(
      (r) =>
        r.status === "waiting" &&
        r.resumeAt &&
        r.waitNode &&
        !r.breakpoints?.includes(r.waitNode),
    )
    .map((r) => r.id);
  const result = new Map<
    string,
    | WorkflowRunCallbackEntity
    | WorkflowRunApprovalEntity
    | { rateLimit: RateLimitWait }
  >();
  if (!ids.length) return result;
  // Read only the latest transition. A previous node may already have resumed.
  const limits = await manager.query<
    { id: string; node: string; quota: RateLimitWait }[]
  >(
    `
  SELECT r.id, r.wait_node AS node, t.metadata->'rateLimit' AS quota
  FROM workflow_runs r CROSS JOIN LATERAL (
   SELECT metadata, event FROM workflow_run_transitions WHERE run_id=r.id ORDER BY sequence DESC LIMIT 1
  ) t WHERE r.id=ANY($1::uuid[]) AND r.status='waiting'
  AND t.event='suspend' AND t.metadata->>'nodeKey'=r.wait_node AND t.metadata ? 'rateLimit'`,
    [ids],
  );
  for (const { id, node, quota } of limits)
    result.set(`${id}:${node}`, { rateLimit: quota });
  const reviews = await manager.findBy(WorkflowRunApprovalEntity, {
    runId: In(ids),
  });
  for (const row of reviews) result.set(`${row.runId}:${row.nodeKey}`, row);
  const rows = await manager.find(WorkflowRunCallbackEntity, {
    where: { runId: In(ids) },
    select: {
      id: true,
      runId: true,
      nodeKey: true,
      expiresAt: true,
      receivedAt: true,
    },
  });
  for (const row of rows) result.set(`${row.runId}:${row.nodeKey}`, row);
  return result;
}

export function runLineage(
  run: WorkflowRunEntity,
  checkpoints: Awaited<ReturnType<typeof waitingCheckpoints>>,
): RunLineage {
  const info: RunLineage = {};
  const checkpoint = checkpoints.get(`${run.id}:${run.waitNode}`);
  if (run.parentRunId && run.parentVersionId && run.parentNodeKey)
    info.parent = {
      runId: run.parentRunId,
      versionId: run.parentVersionId,
      nodeKey: run.parentNodeKey,
    };
  if (run.waitNode && run.waitingForRunId)
    info.wait = { nodeKey: run.waitNode, childRunId: run.waitingForRunId };
  else if (run.waitNode && run.resumeAt)
    info.wait = {
      nodeKey: run.waitNode,
      resumeAt: run.resumeAt.toISOString(),
      ...(checkpoint && "rateLimit" in checkpoint
        ? checkpoint
        : checkpoint instanceof WorkflowRunApprovalEntity
          ? { approval: approvalReview(checkpoint) }
          : checkpoint
            ? {
                callback: {
                  url: `${webhookBaseUrl()}/webhooks/resume/${checkpoint.id}`,
                  expiresAt: checkpoint.expiresAt.toISOString(),
                  receivedAt: checkpoint.receivedAt?.toISOString() ?? null,
                },
              }
            : {}),
      ...(run.breakpoints?.includes(run.waitNode)
        ? {
            breakpoint: true,
            ...(run.debugPolicy?.failed ? { failure: true } : {}),
          }
        : {}),
    };
  return info;
}

export async function mapExecutionResult(
  manager: EntityManager,
  run: WorkflowRunEntity,
): Promise<PlaygroundResult> {
  const history = await new RunTransitionsService(
    manager.getRepository(WorkflowRunEntity),
  ).history(run.id);
  const attempts = await manager.find(NodeAttemptEntity, {
    where: { runId: run.id },
    order: { attempt: "ASC", startedAt: "ASC" },
  });
  attempts.push(...(await reusedAttempts(manager, run)));
  const latest = new Map(attempts.map((a) => [a.nodeKey, a]));
  return {
    executionId: run.id,
    status: run.status,
    ...runLineage(run, await waitingCheckpoints(manager, [run])),
    errorMessage: run.errorMessage,
    output: run.output,
    durationMs:
      (run.finishedAt ?? new Date()).getTime() - run.queuedAt.getTime(),
    events: history.map((t) => t.toStatus),
    attempts: Array.from(
      latest.values(),
      ({ nodeKey, status, output, errorMessage, startedAt, finishedAt }) => ({
        ...(finishedAt
          ? {
              durationMs: Math.max(
                0,
                finishedAt.getTime() - startedAt.getTime(),
              ),
            }
          : {}),
        ...(status === "succeeded" && errorMessage ? { handled: true } : {}),
        nodeKey,
        status,
        output,
      }),
    ),
  };
}
