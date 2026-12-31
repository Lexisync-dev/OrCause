import type { Limiter, Policy, Scope } from "./policy";

const maximum = 30 * 86400000;
export function retryAfter(value: string | null, now: number) {
  if (!value) return 0;
  if (/^\d+$/.test(value))
    return Math.min(maximum, Math.max(1, Number(value)) * 1000);
  if (!/^[A-Za-z]{3}, .* GMT$/.test(value)) return 0;
  const time = Date.parse(value);
  return time > now ? Math.min(maximum, time - now) : 0;
}
export function cooldown(
  policy: Policy,
  response: Pick<Response, "headers" | "status">,
  now = Date.now(),
) {
  const { headers, status } = response;
  const github = policy.provider === "github";
  const exhausted = github && headers.get("x-ratelimit-remaining") === "0";
  const delay = retryAfter(headers.get("retry-after"), now);
  if (
    !exhausted &&
    status !== 429 &&
    !(github && status === 403 && delay) &&
    !(policy.provider === "http" && status === 503 && delay)
  )
    return;
  const reset = headers.get("x-ratelimit-reset");
  const remaining =
    exhausted && reset && /^\d+$/.test(reset) ? Number(reset) * 1000 - now : 0;
  const scope: Scope = github
    ? "account"
    : policy.provider === "google" || policy.provider === "slack"
      ? "operation"
      : "resource";
  const rule = policy.rules.find((r) => r.scope === scope);
  const ms = Math.min(maximum, Math.max(remaining, delay));
  if (rule) return { rule, ms: ms > 0 ? ms : 60000 };
}
// The response may already represent a committed external write.
export async function observe(
  limiter: Limiter,
  policy: Policy,
  response: Response,
) {
  const pause = cooldown(policy, response);
  if (!pause) return;
  try {
    await limiter.cool(pause.rule, pause.ms);
  } catch {
    return "unavailable" as const;
  }
  return "recorded" as const;
}
