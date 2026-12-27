import { Play, Square } from "lucide-react";
import s from "../builder.module.css";
import { WorkflowAction } from "./WorkflowAction";

export function RunButton({
  canRun,
  busy,
  starting,
  cancelling,
  activeRunId,
  start,
  cancel,
}: {
  canRun: boolean;
  busy: boolean;
  starting: boolean;
  cancelling: boolean;
  activeRunId?: string;
  start: () => void;
  cancel: () => void;
}) {
  // Keep one control mounted while dispatch, polling and cancellation settle.
  const stopping = !!activeRunId || cancelling;
  const pending = starting || cancelling;
  const label = cancelling
    ? "Cancelling run"
    : starting
      ? "Starting run"
      : stopping
        ? "Cancel run"
        : "Run workflow";
  const hint = pending
    ? label
    : activeRunId
      ? `Cancel run ${activeRunId.slice(0, 8)}. Completed work cannot be undone.`
      : canRun
        ? "Run published workflow on a worker"
        : "Save and publish before running";

  return (
    <WorkflowAction
      className={s.runButton}
      variant={stopping ? "destructive" : "default"}
      icon={stopping ? Square : Play}
      label={label}
      pending={pending}
      hint={hint}
      disabled={busy || (!stopping && !canRun)}
      onClick={stopping ? cancel : start}
    />
  );
}
