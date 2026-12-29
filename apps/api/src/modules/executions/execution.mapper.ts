import type { PlaygroundResult, RunLineage } from "@workflow/contracts";
import {
  NodeAttemptEntity,
  reusedAttempts,
  WorkflowRunEntity,
} from "@workflow/database";
import type { EntityManager } from "typeorm";
import { RunTransitionsService } from "./services/run-transitions.service";

export function runLineage(run: WorkflowRunEntity): RunLineage {
  const info: RunLineage = {};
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
    ...runLineage(run),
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
