import { createCredentialResolver } from "@workflow/credentials";
import type { NodeContext, NodeExecutor } from "@workflow/engine";
import {
  executeHttpRequest,
  type HttpAccess,
  type HttpKind,
  integrationTarget,
  parseHttpTargets,
} from "@workflow/nodes";
import {
  httpPolicy,
  type Limiter,
  quotaTransport,
} from "@workflow/rate-limiter";
import { Raw } from "typeorm";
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
  quota?: Limiter,
): NodeExecutor {
  return (ctx) =>
    executeHttpRequest(ctx, {
      ...leasedHttpAccess("httpRequest", ctx, runs, workerToken),
      transport: quota
        ? (target, url, init) =>
            quotaTransport(quota, httpPolicy(target))(url, init)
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
      if (
        !(await runs.existsBy({
          id: runId,
          status: "running",
          workerToken,
          leaseUntil: Raw((column) => `${column}>clock_timestamp()`),
        }))
      )
        throw new Error("Inactive workflow run.");
      await send();
    },
  };
}
