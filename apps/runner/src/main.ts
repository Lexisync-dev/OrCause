import { startRunner } from "./server";

const socket = process.env.WORKFLOW_RUNNER_SOCKET;
if (!socket)
  throw new Error("Set WORKFLOW_RUNNER_SOCKET to a private absolute path.");
process.umask(0o077);
const server = startRunner(socket);
for (const signal of ["SIGINT", "SIGTERM"] as const)
  process.once(signal, () => server.stop());
