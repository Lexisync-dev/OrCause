import { observe } from "./cooldown";
import type { Limiter, Policy } from "./policy";
export type QuotaTransport = (
  url: string,
  init: RequestInit,
) => Promise<Response>;
export function quotaTransport(
  limiter: Limiter,
  policy: Policy,
  send: QuotaTransport = fetch,
): QuotaTransport {
  return async (url, init) => {
    init.signal?.throwIfAborted();
    const decision = await limiter.acquire(policy);
    if (!decision.allowed)
      return new Response(null, {
        status: 429,
        headers: {
          "Retry-After": String(Math.ceil(decision.retryAfterMs / 1000)),
        },
      });
    init.signal?.throwIfAborted();
    const response = await send(url, init);
    await observe(limiter, policy, response);
    return response;
  };
}
