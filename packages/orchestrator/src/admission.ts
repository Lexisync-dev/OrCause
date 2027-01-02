import type { ExecutionOptions, Executors } from "@workflow/engine";
import {
  executeDrive,
  executeGitHub,
  executeGmail,
  executeHttpRequest,
  executeSheets,
  executeSlack,
  integrationTarget,
} from "@workflow/nodes";
import { observe as traceOperation } from "@workflow/observability";
import {
  type Admission,
  githubPolicy,
  httpPolicy,
  type Limiter,
  observe,
  type Policy,
  policyFor,
  type QuotaTransport,
  slackPolicy,
} from "@workflow/rate-limiter";
import { httpTargets } from "./http-request";

// One gate per sequential delivery. No grant or token survives a resume.
export function admission(
  handlers: Executors,
  limiter: Limiter,
  runId: string,
) {
  let reserved: { nodeKey: string; policy: Policy } | undefined;
  const admit: NonNullable<ExecutionOptions["admit"]> = async (
    { kind, config, nodeKey },
    subject,
  ) => {
    reserved = undefined;
    let policy: Policy;
    if (kind === "httpRequest" && handlers.httpRequest === executeHttpRequest) {
      const target = integrationTarget("httpRequest", httpTargets(), config);
      if (!target) return;
      policy = httpPolicy(target);
    } else if (
      (kind === "github" && handlers.github === executeGitHub) ||
      (kind === "googleDrive" && handlers.googleDrive === executeDrive) ||
      (kind === "googleSheets" && handlers.googleSheets === executeSheets) ||
      (kind === "gmailSend" && handlers.gmailSend === executeGmail) ||
      (kind === "slackSend" && handlers.slackSend === executeSlack)
    ) {
      const id = String(config.credentialId);
      const account = subject ? await subject(id) : id;
      // Let normal credential validation reject a revoked connection immediately.
      if (account === null) return;
      policy =
        kind === "googleDrive" ||
        kind === "gmailSend" ||
        kind === "googleSheets"
          ? policyFor(
              { provider: "google", account, operation: kind },
              { operation: { limit: 30, ms: 60000 } },
            )
          : kind === "github"
            ? githubPolicy(account, String(config.operation))
            : slackPolicy(account, "chat.postMessage", String(config.channel));
    } else return;
    let decision: Admission;
    try {
      decision = await traceOperation(
        "quota.acquire",
        { runId, nodeKind: kind, mode: policy.provider },
        async (span) => {
          const result = await limiter.acquire(policy);
          if (!result.allowed) {
            span.setAttribute("workflow.quota.scope", result.scope);
            span.setAttribute("workflow.quota.delay_ms", result.retryAfterMs);
          }
          return result;
        },
        {
          outcome: (result) => (result.allowed ? "succeeded" : "waiting"),
          failure: () => "failed",
        },
      );
    } catch {
      // A lost Redis reply may have consumed quota, but no provider request has started.
      return {
        provider: policy.provider,
        scope: "unavailable",
        retryAfterMs: 15000,
      };
    }
    if (!decision.allowed)
      return {
        provider: policy.provider,
        scope: decision.scope,
        retryAfterMs: decision.retryAfterMs,
      };
    reserved = { nodeKey, policy };
    return true;
  };
  function transport(nodeKey: string): QuotaTransport {
    return async (url, init) => {
      if (!reserved || reserved.nodeKey !== nodeKey)
        throw Error("Missing quota reservation.");
      const { policy } = reserved;
      reserved = undefined;
      init.signal?.throwIfAborted();
      const response = await fetch(url, init);
      await traceOperation(
        "quota.cooldown",
        { runId, mode: policy.provider },
        () => observe(limiter, policy, response),
        {
          outcome: (status) =>
            status === "unavailable"
              ? "failed"
              : status === "recorded"
                ? "waiting"
                : "succeeded",
        },
      );
      return response;
    };
  }
  return { admit, transport };
}
