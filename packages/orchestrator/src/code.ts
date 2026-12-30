import type { NodeExecutor } from "@workflow/engine";
import { executeCode } from "@workflow/nodes";
import { observe } from "@workflow/observability";
import { isCodeMode } from "@workflow/types";
import { Raw } from "typeorm";
import type { Runs } from "./lease";

export function codeExecutor(runs: Runs, workerToken?: string): NodeExecutor {
  return async (ctx) => {
    const {
      runId,
      attempt,
      config: { mode },
    } = ctx;
    const cancelled = new AbortController();
    const signal = ctx.signal
      ? AbortSignal.any([ctx.signal, cancelled.signal])
      : cancelled.signal;
    // A fast job needs no extra query. Check long-running jobs serially.
    // The transaction store still guards every write against lost ownership.
    let timer: ReturnType<typeof setTimeout> | undefined;
    let finished = false;
    async function checkOwner() {
      if (finished || signal.aborted || !workerToken) return;
      const current = await runs
        .existsBy({
          id: runId,
          status: "running",
          workerToken,
          leaseUntil: Raw((column) => `${column}>clock_timestamp()`),
        })
        .catch(() => undefined);
      if (finished || signal.aborted) return;
      if (current === false) cancelled.abort();
      else timer = setTimeout(checkOwner, 200);
    }
    if (workerToken) timer = setTimeout(checkOwner, 200);
    try {
      return await observe(
        "sandbox.execute",
        {
          runId,
          attempt,
          nodeKind: "code",
          mode: isCodeMode(mode) ? mode : "invalid",
        },
        () =>
          executeCode({ ...ctx, signal }, process.env.WORKFLOW_RUNNER_SOCKET),
        {
          failure: () =>
            cancelled.signal.aborted
              ? "cancelled"
              : signal.aborted
                ? "interrupted"
                : "failed",
        },
      );
    } finally {
      finished = true;
      clearTimeout(timer);
    }
  };
}
