import { bucketKey } from "./key";
import type { Policy, Provider, Rule, Scope } from "./policy";
export interface Identity {
  provider: Provider;
  account: string;
  operation: string;
  resource?: string;
}
type Windows = Partial<Record<Scope, NonNullable<Rule["window"]>>>;
export function policyFor(
  { provider, account, operation, resource }: Identity,
  windows: Windows = {},
): Policy {
  const path: string[] = [];
  const rules: Rule[] = [];
  function add(scope: Scope, value: string) {
    path.push(value);
    const window = windows[scope];
    // Changing a configured window must not shorten an older policy's retention.
    rules.push({
      scope,
      key: bucketKey([...path, ...(window ? [String(window.ms)] : [])]),
      window,
    });
  }
  add("provider", provider);
  add("account", account);
  add("operation", operation);
  if (resource !== undefined) add("resource", resource);
  else if (windows.resource) throw new Error("Missing quota resource.");
  return { provider, rules };
}
export function githubPolicy(account: string, operation: string) {
  return policyFor({ provider: "github", account, operation });
}
export function slackPolicy(account: string, method: string, channel?: string) {
  const sending = method === "chat.postMessage";
  return policyFor(
    {
      provider: "slack",
      account,
      operation: method,
      resource: sending ? channel : undefined,
    },
    sending ? { resource: { limit: 1, ms: 1000 } } : {},
  );
}
export function httpPolicy(target: {
  url: string;
  method: string;
  credentialId?: string;
  requestsPerMinute?: number;
}) {
  return policyFor(
    {
      provider: "http",
      account: target.credentialId ?? "anonymous",
      operation: target.method,
      resource: target.url,
    },
    target.requestsPerMinute === undefined
      ? {}
      : { resource: { ms: 60000, limit: target.requestsPerMinute } },
  );
}
