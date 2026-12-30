import { chmodSync } from "node:fs";
import {
  failure,
  type Job,
  maxRequestBytes,
  type Result,
  readResult,
  validJob,
} from "@workflow/sandbox";

async function isolate(job: Job): Promise<Result> {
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
  const [status, raw] = await Promise.all([
    child.exited,
    new Response(child.stdout).text(),
  ]);
  if (status !== 0) return failure("CODE_LIMIT");
  return readResult(JSON.parse(raw));
}

export function startRunner(socket: string) {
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
      return Response.json(
        await isolate(job).catch(() => failure("CODE_UNAVAILABLE")),
      );
    },
    error() {
      return new Response(null, { status: 500 });
    },
  });
  chmodSync(socket, 0o600);
  return server;
}
