import { useQueryClient } from "@tanstack/react-query";
import type { WorkspaceRun } from "@workflow/contracts";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  toast,
} from "@workflow/ui";
import { useState } from "react";
import { cancelRun, retryFailedRun } from "../../lib/api/actions";
import { isActiveStatus } from "../../lib/executions/run-state";
import { apiMessage, unwrap } from "../../lib/query/client";

export function BulkActions({
  runs,
  clear,
}: {
  runs: WorkspaceRun[];
  clear: () => void;
}) {
  const client = useQueryClient();
  const [batch, setBatch] = useState<{
    action: "Retry" | "Cancel";
    targets: WorkspaceRun[];
  }>();
  const [completed, setCompleted] = useState<number>();
  const [issues, report] = useState<string[]>([]);
  const active = runs.filter((r) => isActiveStatus(r.status));
  const failed = runs.filter((r) => r.status === "failed");
  async function submit() {
    if (!batch || completed !== undefined) return;
    setCompleted(0);
    const failures: string[] = [];
    for (const [index, run] of batch.targets.entries()) {
      try {
        if (batch.action === "Retry") {
          const result = await unwrap(retryFailedRun(run.workflowId, run.id));
          if (!result.dispatched)
            failures.push(
              `${result.runId.slice(0, 8)} queued, delivery pending`,
            );
        } else await unwrap(cancelRun(run.workflowId, run.id));
      } catch (e) {
        failures.push(
          run.id.slice(0, 8) +
            " · " +
            apiMessage(e, "Unconfirmed. Check the run before trying again."),
        );
      }
      setCompleted(index + 1);
    }
    await client.invalidateQueries({ queryKey: ["workspace-runs"] });
    if (!failures.length) {
      toast.success(
        batch.action === "Retry" ? "Retries requested" : "Runs cancelled",
      );
      close();
    } else report(failures);
  }
  function close() {
    setBatch(undefined);
    setCompleted(undefined);
    report([]);
    clear();
  }
  const busy = completed !== undefined && !issues.length;
  if (!runs.length && !batch) return null;
  return (
    <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg bg-muted px-3 py-2 text-xs">
      {runs.length} selected
      <Button
        variant="outline"
        size="sm"
        disabled={!failed.length}
        onClick={() => setBatch({ action: "Retry", targets: failed })}
      >
        Retry failed ({failed.length})
      </Button>
      <Button
        variant="outline"
        size="sm"
        disabled={!active.length}
        onClick={() => setBatch({ action: "Cancel", targets: active })}
      >
        Cancel active ({active.length})
      </Button>
      <Button size="sm" variant="ghost" onClick={clear}>
        Clear selection
      </Button>
      {batch && (
        <Dialog
          open
          onOpenChange={(v) => {
            if (!v && !busy) {
              if (issues.length) close();
              else setBatch(undefined);
            }
          }}
        >
          <DialogContent showCloseButton={!busy}>
            <DialogTitle>
              {batch.action} {batch.targets.length}{" "}
              {batch.targets.length === 1 ? "run" : "runs"}?
            </DialogTitle>
            <DialogDescription>
              {batch.action === "Retry"
                ? "Retries start at the failed node. External actions may run again."
                : "Stopping these runs cannot undo work already completed."}
            </DialogDescription>
            <div className="max-h-48 overflow-auto text-xs">
              {issues.length ? (
                <>
                  <strong>{issues.length} need attention</strong>
                  {issues.map((message) => (
                    <p key={message}>{message}</p>
                  ))}
                </>
              ) : (
                batch.targets.map((r) => (
                  <p key={r.id}>
                    {r.id.slice(0, 8)} · {r.workflowName}
                  </p>
                ))
              )}
            </div>
            <DialogFooter>
              {issues.length ? (
                <Button onClick={close}>Done</Button>
              ) : (
                <>
                  <Button
                    variant="ghost"
                    disabled={busy}
                    onClick={() => setBatch(undefined)}
                  >
                    Go back
                  </Button>
                  <Button disabled={busy} onClick={submit}>
                    {busy
                      ? `${completed} / ${batch.targets.length}`
                      : `Confirm ${batch.action.toLowerCase()}`}
                  </Button>
                </>
              )}
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
