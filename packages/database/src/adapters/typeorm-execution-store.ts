import type {
  ExecutionStore,
  RunRecord,
  RunTransaction,
} from "@workflow/engine";
import { WorkflowRuntime } from "@workflow/engine";
import { IsNull, Not, type Repository } from "typeorm";
import { NodeAttemptEntity } from "../entities/node-attempt.entity";
import { WorkflowRunTransitionEntity } from "../entities/run-transition.entity";
import { WorkflowNodeEntity } from "../entities/workflow-node.entity";
import { WorkflowRunEntity } from "../entities/workflow-run.entity";
import { WorkflowRunApprovalEntity } from "../entities/workflow-run-approval.entity";
import { WorkflowRunCallbackEntity } from "../entities/workflow-run-callback.entity";
import { enqueueFailureHandler } from "../repositories/error-handler.repository";
import { callChild } from "../repositories/sub-workflow.repository";

import { reusedAttempts } from "./retry-outputs";

export interface WorkerLease {
  token: string;
  durationMs: number;
  maxRecoveries: number;
  replayableKinds: ReadonlySet<string>;
}

export class ArchivedWorkflowError extends Error {}
export class LeaseLostError extends Error {}

export class TypeOrmExecutionStore
  implements ExecutionStore<WorkflowRunEntity>
{
  constructor(
    private readonly runs: Repository<WorkflowRunEntity>,
    private readonly lease?: WorkerLease,
  ) {}

  create(run: Omit<RunRecord, "id">) {
    return this.runs.manager.transaction(async (manager) => {
      // Serialize the last availability check with archive, even after API validation.
      const rows = await manager.query(
        "SELECT w.id FROM workflows w JOIN workflow_versions v ON v.workflow_id=w.id WHERE v.id=$1 AND w.archived_at IS NULL FOR SHARE OF w",
        [run.versionId],
      );
      if (!rows.length)
        throw new ArchivedWorkflowError("Workflow unavailable.");
      return manager.save(this.runs.create(run));
    });
  }

  withRun<T>(
    runId: string,
    work: (tx: RunTransaction<WorkflowRunEntity>) => Promise<T>,
    purpose?: "claim",
  ): Promise<T> {
    return this.runs.manager.transaction(async (manager) => {
      const run = await manager.findOne(WorkflowRunEntity, {
        where: { id: runId },
        lock: { mode: "pessimistic_write" },
      });
      if (!run) throw new Error("Workflow run not found");
      let recovery: RunTransaction<WorkflowRunEntity>["recovery"];
      let resuming = false;
      let lockedAt: Date | undefined;
      const lease = this.lease;
      if (lease) {
        const [{ now }] = await manager.query(
          "SELECT clock_timestamp() AS now",
        );
        lockedAt = now;
        if (purpose === "claim") {
          resuming =
            run.status === "waiting" &&
            (run.waitingForRunId
              ? await manager.existsBy(WorkflowRunEntity, {
                  id: run.waitingForRunId,
                  parentRunId: run.id,
                  finishedAt: Not(IsNull()),
                })
              : !!run.resumeAt && run.resumeAt <= now);
          if (
            resuming ||
            (run.status === "running" &&
              run.leaseUntil &&
              run.leaseUntil <= now)
          ) {
            recovery = {
              attempts: await manager.find(NodeAttemptEntity, {
                where: { runId },
              }),
              exhausted: !resuming && run.recoveryCount >= lease.maxRecoveries,
              replayableKinds: lease.replayableKinds,
            };
            if (!resuming && !recovery.exhausted) run.recoveryCount++;
          }
          if (run.status === "queued" || recovery) {
            run.workerToken = lease.token;
            run.leaseUntil = new Date(now.getTime() + lease.durationMs);
            // Only an expired lease takeover stays running without an FSM transition.
            if (recovery && !resuming) await manager.save(run);
          }
        } else if (
          run.status === "running" &&
          (run.workerToken !== lease.token ||
            !run.leaseUntil ||
            run.leaseUntil <= now)
        ) {
          throw new LeaseLostError("Worker no longer owns this run.");
        }
      }
      return work({
        run,
        recovery,
        resuming,
        lockedAt,
        confirmLease: lease
          ? async () => {
              const [row] = await manager.query(
                "SELECT clock_timestamp() AS now FROM workflow_runs WHERE id=$1 AND status='running' AND worker_token=$2 AND lease_until>clock_timestamp()",
                [run.id, lease.token],
              );
              if (!row)
                throw new LeaseLostError("Lease expired during admission.");
              return row.now;
            }
          : undefined,
        async credentialSubject(id) {
          const [row] = await manager.query(
            `SELECT c.oauth->>'subject' AS subject FROM credentials c
          JOIN workflows w ON w.workspace_id=c.workspace_id
          JOIN workflow_versions v ON v.workflow_id=w.id
          WHERE v.id=$1 AND c.id=$2 AND c.revoked_at IS NULL`,
            [run.versionId, id],
          );
          return row ? (row.subject ?? id) : null;
        },
        waitForApproval: lease
          ? async (nodeKey, expiresAt, prompt) => {
              const key = { runId: run.id, nodeKey };
              const existing = await manager.findOneBy(
                WorkflowRunApprovalEntity,
                key,
              );
              if (existing)
                return {
                  expiresAt: existing.expiresAt,
                  decision: existing.outcome(),
                };
              await manager.insert(WorkflowRunApprovalEntity, {
                ...key,
                versionId: run.versionId,
                expiresAt,
                prompt,
              });
              return { expiresAt, decision: null };
            }
          : undefined,
        waitForWebhook: lease
          ? async (nodeKey, expiresAt) => {
              const key = { runId: run.id, nodeKey };
              const existing = await manager.findOneBy(
                WorkflowRunCallbackEntity,
                key,
              );
              if (existing) return existing;
              await manager.insert(WorkflowRunCallbackEntity, {
                ...key,
                versionId: run.versionId,
                expiresAt,
              });
              return { expiresAt, body: null };
            }
          : undefined,
        callChild: lease
          ? (nodeKey, versionId, input) =>
              callChild(manager, run, nodeKey, versionId, input)
          : undefined,
        retry:
          purpose === "claim" && run.retryNode
            ? {
                nodeKey: run.retryNode,
                attempts: await reusedAttempts(manager, run),
              }
            : undefined,
        nodes: async () => {
          const nodes = await manager.find(WorkflowNodeEntity, {
            where: { versionId: run.versionId },
            relations: { outgoing: true },
            order: {
              nodeKey: "ASC",
              outgoing: {
                targetKey: "ASC",
                sourcePort: "ASC",
                targetPort: "ASC",
              },
            },
          });
          // Override only this execution plan. The published node stays immutable.
          if (run.useRunInput) {
            for (const node of nodes)
              if (node.kind === "manual")
                node.config = {
                  ...node.config,
                  json: JSON.stringify(run.input),
                };
          }
          return nodes;
        },
        activeAttempts: () =>
          manager.find(NodeAttemptEntity, {
            where: { runId, status: "running" },
          }),
        async saveAttempt(attempt) {
          await manager.save(NodeAttemptEntity, attempt);
        },
        async saveRun(change) {
          const childId = run.waitingForRunId;
          if (change.toStatus !== "waiting") {
            run.resumeAt = null;
            run.waitingForRunId = null;
          }
          if (run.finishedAt) run.waitNode = null;
          if (change.toStatus !== "running") {
            run.workerToken = null;
            run.leaseUntil = null;
          }
          await manager.save(run);
          await manager.save(WorkflowRunTransitionEntity, change);
          // Acquire locks from parent to child only. Children never lock
          // parents on completion. The scheduler observes their commit.
          if (change.toStatus === "cancelled" && childId) {
            const child = await manager.findOne(WorkflowRunEntity, {
              where: { id: childId, parentRunId: run.id },
              lock: { mode: "pessimistic_write" },
            });
            if (child && !child.finishedAt) {
              const store = new TypeOrmExecutionStore(
                manager.getRepository(WorkflowRunEntity),
              );
              await new WorkflowRuntime(store).cancel(child.id, {
                parentRunId: run.id,
              });
            }
          }
          if (change.toStatus === "failed")
            await enqueueFailureHandler(manager, change);
        },
      });
    });
  }
}
