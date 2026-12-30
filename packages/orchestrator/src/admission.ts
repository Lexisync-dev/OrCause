import type { ExecutionOptions, Executors } from "@workflow/engine";
import {
  executeGitHub,
  executeHttpRequest,
  executeSlack,
  integrationTarget,
} from "@workflow/nodes";
import {
  type Admission,
  githubPolicy,
  httpPolicy,
  type Limiter,
  observe,
  type Policy,
  type QuotaTransport,
  slackPolicy,
} from "@workflow/rate-limiter";
import { httpTargets } from "./http-request";

// One gate per sequential delivery. No grant or token survives a resume.
export function admission(handlers: Executors, limiter: Limiter) {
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
      (kind === "slackSend" && handlers.slackSend === executeSlack)
    ) {
      const id = String(config.credentialId);
      const account = subject ? await subject(id) : id;
      policy =
        kind === "github"
          ? githubPolicy(account, String(config.operation))
          : slackPolicy(account, "chat.postMessage", String(config.channel));
    } else return;
    let decision: Admission;
    try {
      decision = await limiter.acquire(policy);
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
      await observe(limiter, policy, response);
      return response;
    };
  }
  return { admit, transport };
}
