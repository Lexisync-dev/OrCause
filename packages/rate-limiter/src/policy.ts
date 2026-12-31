export type Provider = "google" | "github" | "slack" | "http";
export type Scope = "provider" | "account" | "operation" | "resource";
export interface Rule {
  readonly scope: Scope;
  readonly key: string;
  // No window means a cooldown-only rule.
  readonly window?: { limit: number; ms: number };
}
export interface Policy {
  provider: Provider;
  rules: readonly Rule[];
}
export type Admission =
  { allowed: true } | { allowed: false; retryAfterMs: number; scope: Scope };
export interface Limiter {
  acquire(policy: Policy): Promise<Admission>;
  cool(rule: Rule, delayMs: number): Promise<void>;
}
export function duration(ms: number) {
  if (!Number.isSafeInteger(ms) || ms < 1 || ms > 30 * 86400000)
    throw new RangeError("Invalid rate limit delay.");
  return ms;
}
export function validate(policy: Policy) {
  const seen = new Set<string>();
  if (!policy.rules.length || policy.rules.length > 8)
    throw new RangeError("Invalid rule count.");
  for (const { key, window } of policy.rules) {
    if (!/^workflow:quota:v1:[a-f0-9]{64}$/.test(key) || seen.has(key))
      throw new Error("Invalid rate limit key.");
    seen.add(key);
    if (window) {
      duration(window.ms);
      if (
        !Number.isSafeInteger(window.limit) ||
        window.limit < 1 ||
        window.limit > 10000
      )
        throw new RangeError("Invalid quota.");
    }
  }
}
