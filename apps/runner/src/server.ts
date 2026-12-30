import { chmodSync } from "node:fs";
import {
  failure,
  type Job,
  maxRequestBytes,
  type Result,
  readResult,
  validJob,
} from "@workflow/sandbox";

async function isolate(job: Job, signal: AbortSignal): Promise<Result> {
  if (signal.aborted) return failure("CODE_CANCELLED");
  const child = Bun.spawn(
    [
      process.execPath,
      "--no-env-file",
      "--no-install",
      `${import.meta.dir}/child.ts`,
    ],
    {
      stdin: new Blob([JSON.stringify(job)]),
      stdout: "pipe",
      stderr: "ignore",
      env: {},
      cwd: import.meta.dir,
    },
  );
  // The parent also stops code inside a long native guest operation where
  // the VM interrupt callback may not run. Keep the slot until the child exits.
  const kill = () => child.kill("SIGKILL");
  let expired = false;
  const timer = setTimeout(() => {
    expired = true;
    kill();
  }, 2500);
  signal.addEventListener("abort", kill, { once: true });
  try {
    const [status, raw] = await Promise.all([
      child.exited,
      new Response(child.stdout).text(),
    ]);
    if (signal.aborted) return failure("CODE_CANCELLED");
    if (expired) return failure("CODE_TIMEOUT");
    if (status !== 0) return failure("CODE_LIMIT");
    return readResult(JSON.parse(raw));
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", kill);
    if (child.exitCode === null) {
      kill();
      await child.exited;
    }
  }
}

export function startRunner(socket: string, slots = 4) {
  let active = 0;
  if (!socket.startsWith("/"))
    throw new Error("Use an absolute runner socket path.");
  const server = Bun.serve({
    unix: socket,
    development: false,
    maxRequestBodySize: maxRequestBytes,
    async fetch(req) {
      const path = new URL(req.url).pathname;
      if (req.method === "GET" && path === "/health")
        return new Response("ready");
      if (req.method !== "POST" || path !== "/v1/execute")
        return new Response(null, { status: 404 });
      const job = await req.json().catch(() => null);
      if (!validJob(job)) return Response.json(failure("CODE_INPUT"));
      if (active >= slots) return Response.json(failure("CODE_BUSY"));
      active++;
      try {
        return Response.json(
          await isolate(job, req.signal).catch(() =>
            failure("CODE_UNAVAILABLE"),
          ),
        );
      } finally {
        active--;
      }
    },
    error() {
      return new Response(null, { status: 500 });
    },
  });
  chmodSync(socket, 0o600);
  return server;
}
