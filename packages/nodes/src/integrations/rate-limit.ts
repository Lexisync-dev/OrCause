import type { HttpTarget } from "@workflow/types";

// Per worker process, shared across runs and integrations calling the same target.
export function createRateLimiter(now = () => performance.now()) {
  const buckets = new Map<string, number[]>();
  return ({
    url,
    method,
    credentialId,
    requestsPerMinute: limit,
  }: HttpTarget) => {
    if (limit === undefined) return true;
    const key = JSON.stringify([url, method, credentialId]);
    const time = now();
    const cutoff = time - 60_000;
    for (const [id, hits] of buckets)
      if (hits[hits.length - 1] <= cutoff) buckets.delete(id);
    const hits = buckets.get(key) ?? [];
    while (hits.length && hits[0] <= cutoff) hits.shift();
    if (hits.length >= limit) return false;
    hits.push(time);
    buckets.set(key, hits);
    return true;
  };
}
