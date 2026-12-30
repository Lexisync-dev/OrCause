import { githubFailures } from "@workflow/errors";
export function nextPage(headers: Headers, page: number) {
  return page < 1000 && headers.get("link")?.includes('rel="next"')
    ? page + 1
    : null;
}
export function githubLimits(clock = Date.now) {
  const blocked = new Map<string, number>();
  return {
    check(id: string) {
      const now = clock();
      for (const [key, until] of blocked) if (until <= now) blocked.delete(key);
      if (blocked.has(id)) throw githubFailures.limit;
    },
    observe(id: string, { headers, status }: Response, local = true) {
      const now = clock();
      const exhausted = headers.get("x-ratelimit-remaining") === "0";
      const seconds = Number(headers.get("retry-after"));
      const limited =
        status === 429 || (status === 403 && (exhausted || seconds > 0));
      if (local && (limited || exhausted)) {
        const reset = exhausted
          ? Number(headers.get("x-ratelimit-reset")) * 1000
          : 0;
        const deadline = Math.max(
          reset || 0,
          seconds > 0 ? now + seconds * 1000 : 0,
        );
        blocked.set(
          id,
          Math.max(
            blocked.get(id) ?? 0,
            deadline > now ? deadline : now + 60000,
          ),
        );
      }
      if (limited) throw githubFailures.limit;
      if (status === 401) throw githubFailures.auth;
      if (status === 403) throw githubFailures.scope;
      if (status === 404) throw githubFailures.missing;
      if (status === 422 || status === 409 || status === 400)
        throw githubFailures.invalid;
      if (status < 200 || status >= 300) throw githubFailures.failed;
    },
  };
}
export const limits = githubLimits();
