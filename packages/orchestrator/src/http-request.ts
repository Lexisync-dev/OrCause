import { createCredentialResolver } from "@workflow/credentials";
import type { NodeContext, NodeExecutor } from "@workflow/engine";
import {
  executeHttpRequest,
  type HttpAccess,
  type HttpKind,
  integrationTarget,
  parseHttpTargets,
} from "@workflow/nodes";
import type { QuotaTransport } from "@workflow/rate-limiter";
import type { Runs } from "./lease";

export function httpTargets() {
  return parseHttpTargets(
    process.env.WORKFLOW_HTTP_TARGETS || "[]",
    process.env.WORKFLOW_ENV === "local",
  );
}
export function leasedHttpRequest(
  runs: Runs,
  workerToken: string,
  transport?: (key: string) => QuotaTransport,
): NodeExecutor {
  return (ctx) =>
    executeHttpRequest(ctx, {
      ...leasedHttpAccess("httpRequest", ctx, runs, workerToken),
      transport: transport
        ? (_, url, init) => transport(ctx.nodeKey)(url, init)
        : undefined,
    });
}

export function leasedHttpAccess(
  nodeKind: HttpKind,
  ctx: NodeContext,
  runs: Runs,
  workerToken: string,
): HttpAccess {
  const targets = httpTargets();
  return {
    targets,
    async authorize(target, send) {
      if (
        ctx.attempt !== 1 ||
        target !== integrationTarget(nodeKind, targets, ctx.config)
      )
        throw new Error("HTTP operation denied.");
      const { runId, nodeKey } = ctx;
      if (target.kind) {
        const resolve = createCredentialResolver(runs.manager.dataSource);
        return resolve(
          {
            runId,
            nodeKey,
            workerToken,
            nodeKind,
            credentialId: target.credentialId,
            credentialKind: target.kind,
          },
          send,
        );
      }
      const [active] = await runs.query(
        "SELECT 1 FROM workflow_runs WHERE id=$1 AND worker_token=$2 AND status='running' AND lease_until>clock_timestamp()",
        [runId, workerToken],
      );
      if (!active) throw new Error("Inactive workflow run.");
      await send();
    },
  };
}
