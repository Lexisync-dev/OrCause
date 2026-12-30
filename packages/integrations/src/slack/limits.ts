import { slackFailure } from "@workflow/errors";
import type { Transport } from "./client";

function pause(ms: number, signal?: AbortSignal | null) {
  signal?.throwIfAborted();
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", abort);
      resolve();
    }, ms);
    function abort() {
      clearTimeout(timer);
      reject(signal?.reason);
    }
    signal?.addEventListener("abort", abort, { once: true });
  });
}

export function createSlackLimits(
  now = () => performance.now(),
  sleep = pause,
) {
  const deadlines = new Map<string, number>();
  return (credentialId: string, transport: Transport = fetch): Transport =>
    async (url, init) => {
      const method = new URL(url).pathname;
      const key = `${credentialId}:${method}`;
      const send = method === "/api/chat.postMessage";
      for (let attempt = 0; ; attempt++) {
        init.signal?.throwIfAborted();
        const time = now();
        for (const [id, end] of deadlines)
          if (end <= time) deadlines.delete(id);
        if (deadlines.has(key)) throw slackFailure("SLACK_RATE_LIMIT");
        if (send) {
          const channelKey = `${key}:${JSON.parse(String(init.body)).channel}`;
          if (deadlines.has(channelKey)) throw slackFailure("SLACK_RATE_LIMIT");
          deadlines.set(channelKey, time + 1000);
        }
        const response = await transport(url, init);
        if (response.status !== 429) return response;
        const raw = response.headers.get("retry-after") ?? "";
        const ms = /^\d{1,7}$/.test(raw)
          ? Math.max(1, Number(raw)) * 1000
          : 60000;
        deadlines.set(key, Math.max(deadlines.get(key) ?? 0, now() + ms));
        await response.body?.cancel();
        if (send || attempt !== 0 || ms > 2000)
          throw slackFailure("SLACK_RATE_LIMIT");
        await sleep(ms, init.signal);
      }
    };
}
export const slackTransport = createSlackLimits();
