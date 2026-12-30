import { createCredentialResolver } from "@workflow/credentials";
import {
  CredentialEntity,
  LOCAL_WORKSPACE_ID,
  type WorkerLease,
  type WorkflowRunEntity,
} from "@workflow/database";
import type { Executors } from "@workflow/engine";
import {
  githubDelivery,
  slackDelivery,
  slackTransport,
} from "@workflow/integrations";
import { createLogger } from "@workflow/logger";
import {
  acceptsChildInput,
  executeGitHub,
  executeHttpRequest,
  executeLoop,
  executeSlack,
  replayableKinds,
  waitUntil,
} from "@workflow/nodes";
import {
  githubPolicy,
  type Limiter,
  quotaTransport,
  slackPolicy,
} from "@workflow/rate-limiter";
import type { Repository } from "typeorm";
import { heartbeat } from "./heartbeat";
import { leasedHttpRequest } from "./http-request";
import { loopJournal } from "./loop-journal";
import { WorkflowOrchestrator } from "./orchestrator";

export type Runs = Repository<WorkflowRunEntity>;
const leaseMs = 30000;
// Only these local, side-effect-free handlers can be restarted after an
// ambiguous outcome. Registering a new handler does not opt it into replay.
export function freshLease(): WorkerLease {
  return {
    token: crypto.randomUUID(),
    durationMs: leaseMs,
    maxRecoveries: 3,
    replayableKinds: new Set(replayableKinds),
  };
}

export async function executeLeased(
  runs: Runs,
  id: string,
  handlers: Executors,
  quota?: Limiter,
) {
  const lease = freshLease();
  const runtime = new WorkflowOrchestrator(runs, lease);
  let renewing: Promise<void> | undefined;
  const timer = setInterval(() => {
    renewing ??= heartbeat(runs, id, lease)
      .catch(() =>
        createLogger("lease").error("heartbeat.failed", { runId: id }),
      )
      .finally(() => {
        renewing = undefined;
      });
  }, lease.durationMs / 3);
  try {
    const leased = { ...handlers };
    async function account(id: string) {
      const row = await runs.manager.findOne(CredentialEntity, {
        where: { id, workspaceId: LOCAL_WORKSPACE_ID },
        select: { oauth: true },
      });
      return row?.oauth?.subject ?? id;
    }
    if (handlers.github === executeGitHub)
      leased.github = async (ctx) =>
        executeGitHub(
          ctx,
          githubDelivery(
            String(ctx.config.credentialId),
            (send) =>
              createCredentialResolver(runs.manager.dataSource)(
                {
                  runId: ctx.runId,
                  nodeKey: ctx.nodeKey,
                  workerToken: lease.token,
                  nodeKind: "github",
                  credentialKind: "githubPat",
                  credentialId: String(ctx.config.credentialId),
                },
                send,
              ),
            ctx.signal,
            quota
              ? quotaTransport(
                  quota,
                  githubPolicy(
                    await account(String(ctx.config.credentialId)),
                    String(ctx.config.operation),
                  ),
                )
              : undefined,
          ),
        );
    if (handlers.slackSend === executeSlack)
      leased.slackSend = async (ctx) =>
        executeSlack(
          ctx,
          slackDelivery(
            (send) =>
              createCredentialResolver(runs.manager.dataSource)(
                {
                  runId: ctx.runId,
                  nodeKey: ctx.nodeKey,
                  workerToken: lease.token,
                  nodeKind: "slackSend",
                  credentialKind: "slackBot",
                  credentialId: String(ctx.config.credentialId),
                },
                send,
              ),
            ctx.signal,
            quota
              ? quotaTransport(
                  quota,
                  slackPolicy(
                    await account(String(ctx.config.credentialId)),
                    "chat.postMessage",
                    String(ctx.config.channel),
                  ),
                )
              : slackTransport(String(ctx.config.credentialId)),
          ),
        );
    if (handlers.httpRequest === executeHttpRequest)
      leased.httpRequest = leasedHttpRequest(runs, lease.token, quota);
    if (handlers.loopOverItems === executeLoop)
      leased.loopOverItems = (ctx) =>
        executeLoop(ctx, loopJournal(runs, lease.token, ctx));
    return await runtime.execute(id, leased, {
      acceptsChildInput,
      suspendUntil: (node, now) =>
        node.kind === "waitForWebhook" || node.kind === "humanApproval"
          ? waitUntil({ ...node.config, mode: "duration" }, now)
          : node.kind === "wait"
            ? waitUntil(node.config, now)
            : undefined,
    });
  } finally {
    clearInterval(timer);
    await renewing;
  }
}
