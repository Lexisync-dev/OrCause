import { executionConfig } from "@workflow/config";
import {
  TypeOrmExecutionStore,
  type WorkerLease,
  type WorkflowRunEntity,
} from "@workflow/database";
import {
  type ExecutionOptions,
  type Executors,
  InvalidTransitionError,
  type NodeExecutor,
  WorkflowRuntime,
} from "@workflow/engine";
import { checkNodeVersion, executeCode } from "@workflow/nodes";
import { observe } from "@workflow/observability";
import { codeExecutor } from "./code";
import type { Runs } from "./lease";

export function isDuplicateDelivery(error: unknown) {
  return (
    error instanceof InvalidTransitionError &&
    error.event === "start" &&
    error.state !== "queued"
  );
}

// A single budget covers every node in this delivery, including node retries.
function bounded(handler: NodeExecutor, deadline: number): NodeExecutor {
  return async (context) => {
    const remaining = deadline - performance.now();
    if (remaining <= 0) throw new Error("Run timed out");
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(new Error("Run timed out"));
        }, remaining);
      });
      const result = await Promise.race([
        handler({ ...context, signal: controller.signal }),
        timeout,
      ]);
      if (performance.now() >= deadline) throw new Error("Run timed out");
      return result;
    } finally {
      clearTimeout(timer);
    }
  };
}

export class WorkflowOrchestrator extends WorkflowRuntime<WorkflowRunEntity> {
  private readonly codeHandler: NodeExecutor;
  private readonly mode: string;
  constructor(runs: Runs, lease?: WorkerLease) {
    super(new TypeOrmExecutionStore(runs, lease));
    this.codeHandler = codeExecutor(runs, lease?.token);
    this.mode = lease ? executionConfig().mode : "preview";
  }
  override execute(
    id: string,
    handlers: Executors,
    options: ExecutionOptions = {},
  ) {
    const deadline = performance.now() + executionConfig().timeoutMs;
    if (handlers.code === executeCode)
      handlers = {
        ...handlers,
        code: this.codeHandler,
      };
    const guarded = Object.fromEntries(
      Object.entries(handlers).map(([kind, handler]) => [
        kind,
        ((ctx) =>
          observe(
            "node.execute",
            { runId: id, nodeKind: kind, attempt: ctx.attempt },
            async () => {
              checkNodeVersion(kind, ctx.config);
              return bounded(handler, deadline)(ctx);
            },
          )) satisfies NodeExecutor,
      ]),
    );
    return observe(
      "workflow.execute",
      { runId: id, mode: this.mode },
      () => super.execute(id, guarded, options),
      {
        failure: (error) =>
          isDuplicateDelivery(error) ? "duplicate" : "interrupted",
        outcome: (run) =>
          run.status === "waiting" ||
          run.status === "succeeded" ||
          run.status === "cancelled"
            ? run.status
            : "failed",
      },
    );
  }
}
