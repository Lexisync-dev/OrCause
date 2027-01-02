import {
  createCredentialResolver,
  runConnector,
  runMongodb,
  runMysql,
  runPostgres,
  runRedis,
} from "@workflow/credentials";
import type { WorkerLease, WorkflowRunEntity } from "@workflow/database";
import type { Executors } from "@workflow/engine";
import {
  driveRequest,
  githubDelivery,
  gmailRequest,
  googleDelivery,
  sheetsRequest,
  slackDelivery,
  slackTransport,
} from "@workflow/integrations";
import { createLogger } from "@workflow/logger";
import {
  acceptsChildInput,
  connectorHandlers,
  executeDrive,
  executeGitHub,
  executeGmail,
  executeHttpRequest,
  executeLoop,
  executeMongodb,
  executeMysql,
  executePostgres,
  executeRedis,
  executeSheets,
  executeSlack,
  replayableKinds,
  waitUntil,
} from "@workflow/nodes";
import type { Limiter } from "@workflow/rate-limiter";
import { connectorKinds } from "@workflow/types";
import type { Repository } from "typeorm";
import { admission } from "./admission";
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
    const gate = quota ? admission(handlers, quota, id) : undefined;
    for (const kind of connectorKinds) {
      const handler = connectorHandlers[kind];
      if (handlers[kind] !== handler) continue;
      leased[kind] = (ctx) =>
        handler(ctx, async (op, args) => {
          let result: import("@workflow/types").Json = null;
          await createCredentialResolver(runs.manager.dataSource)(
            {
              runId: ctx.runId,
              nodeKey: ctx.nodeKey,
              workerToken: lease.token,
              nodeKind: kind,
              credentialKind: kind,
              credentialId: String(ctx.config.credentialId),
            },
            async (secret) => {
              result = await runConnector(kind, secret, op, args, ctx.signal);
            },
          );
          return result;
        });
    }
    if (handlers.redis === executeRedis)
      leased.redis = (ctx) =>
        executeRedis(ctx, async (plan) => {
          let result: import("@workflow/types").Json = null;
          await createCredentialResolver(runs.manager.dataSource)(
            {
              runId: ctx.runId,
              nodeKey: ctx.nodeKey,
              workerToken: lease.token,
              nodeKind: "redis",
              credentialKind: "redis",
              credentialId: String(ctx.config.credentialId),
            },
            async (secret) => {
              result = await runRedis(secret, plan, ctx.signal);
            },
          );
          return result;
        });
    if (handlers.mongodb === executeMongodb)
      leased.mongodb = (ctx) =>
        executeMongodb(ctx, async (plan) => {
          let result: import("@workflow/types").Json = null;
          await createCredentialResolver(runs.manager.dataSource)(
            {
              runId: ctx.runId,
              nodeKey: ctx.nodeKey,
              workerToken: lease.token,
              nodeKind: "mongodb",
              credentialKind: "mongodb",
              credentialId: String(ctx.config.credentialId),
            },
            async (secret) => {
              result = await runMongodb(secret, plan, ctx.signal);
            },
          );
          return result;
        });
    if (handlers.mysql === executeMysql)
      leased.mysql = (ctx) =>
        executeMysql(ctx, async (plan) => {
          let result: import("@workflow/types").Json = null;
          await createCredentialResolver(runs.manager.dataSource)(
            {
              runId: ctx.runId,
              nodeKey: ctx.nodeKey,
              workerToken: lease.token,
              nodeKind: "mysql",
              credentialKind: "mysql",
              credentialId: String(ctx.config.credentialId),
            },
            async (secret) => {
              result = await runMysql(secret, plan, ctx.signal);
            },
          );
          return result;
        });
    if (handlers.postgres === executePostgres)
      leased.postgres = (ctx) =>
        executePostgres(ctx, async (plan) => {
          let result: import("@workflow/types").Json = null;
          await createCredentialResolver(runs.manager.dataSource)(
            {
              runId: ctx.runId,
              nodeKey: ctx.nodeKey,
              workerToken: lease.token,
              nodeKind: "postgres",
              credentialKind: "postgres",
              credentialId: String(ctx.config.credentialId),
            },
            async (secret) => {
              result = await runPostgres(secret, plan, ctx.signal);
            },
          );
          return result;
        });
    if (handlers.github === executeGitHub)
      leased.github = (ctx) =>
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
            gate?.transport(ctx.nodeKey),
          ),
        );
    for (const [kind, execute, request] of [
      ["gmailSend", executeGmail, gmailRequest],
      ["googleDrive", executeDrive, driveRequest],
      ["googleSheets", executeSheets, sheetsRequest],
    ] as const) {
      if (handlers[kind] === execute)
        leased[kind] = (ctx) =>
          execute(
            ctx,
            googleDelivery(
              request,
              (send) =>
                createCredentialResolver(runs.manager.dataSource)(
                  {
                    runId: ctx.runId,
                    nodeKey: ctx.nodeKey,
                    workerToken: lease.token,
                    nodeKind: kind,
                    credentialKind: "googleOAuth",
                    credentialId: String(ctx.config.credentialId),
                  },
                  send,
                ),
              ctx.signal,
              gate?.transport(ctx.nodeKey),
            ),
          );
    }
    if (handlers.slackSend === executeSlack)
      leased.slackSend = (ctx) =>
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
            gate?.transport(ctx.nodeKey) ??
              slackTransport(String(ctx.config.credentialId)),
          ),
        );
    if (handlers.httpRequest === executeHttpRequest)
      leased.httpRequest = leasedHttpRequest(
        runs,
        lease.token,
        gate?.transport,
      );
    if (handlers.loopOverItems === executeLoop)
      leased.loopOverItems = (ctx) =>
        executeLoop(ctx, loopJournal(runs, lease.token, ctx));
    return await runtime.execute(id, leased, {
      admit: gate?.admit,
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
