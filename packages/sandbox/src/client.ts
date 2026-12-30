import {
  bytes,
  failure,
  type Job,
  maxRequestBytes,
  maxValueBytes,
  type Result,
  readResult,
  validJob,
} from "./protocol";

// Only Bun clients support this private transport. Never fall back to TCP.
export async function runCode(
  job: Job,
  socket: string | undefined,
  signal?: AbortSignal,
): Promise<Result> {
  if (!("Bun" in globalThis) || !socket?.startsWith("/"))
    return failure("CODE_UNAVAILABLE");
  if (signal?.aborted) return failure("CODE_CANCELLED");
  if (!validJob(job)) return failure("CODE_INPUT");
  const body = JSON.stringify(job);
  if (bytes(body) > maxRequestBytes) return failure("CODE_INPUT");
  const timeout = AbortSignal.timeout(5000);
  try {
    const init = {
      unix: socket,
      method: "POST",
      body,
      redirect: "error" as const,
      headers: { "content-type": "application/json" },
      signal: signal ? AbortSignal.any([timeout, signal]) : timeout,
    };
    const res = await fetch("http://localhost/v1/execute", init);
    if (!res.ok || !res.body) return failure("CODE_UNAVAILABLE");
    const reader = res.body.getReader();
    const decoder = new TextDecoder("utf-8", { fatal: true });
    let size = 0,
      text = "";
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      size += part.value.length;
      if (size > maxValueBytes + 1024) {
        await reader.cancel();
        return failure("CODE_OUTPUT");
      }
      text += decoder.decode(part.value, { stream: true });
    }
    return readResult(JSON.parse(text + decoder.decode()));
  } catch {
    return failure(
      signal?.aborted
        ? "CODE_CANCELLED"
        : timeout.aborted
          ? "CODE_TIMEOUT"
          : "CODE_UNAVAILABLE",
    );
  }
}
