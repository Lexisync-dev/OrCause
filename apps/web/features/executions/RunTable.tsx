import {
  type ExecutionSort,
  executionSorts,
  type WorkspaceRun,
} from "@workflow/contracts";
import {
  Button,
  Choice,
  ChoiceOption,
  StatusBadge,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workflow/ui";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  ChevronRight,
  Columns2,
} from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { isActiveStatus } from "../../lib/executions/run-state";
import { displayTime, usePreferences } from "../../lib/stores/preferences";
import { elapsed } from "../analytics/report";
import { Glyph } from "../workflow-builder/nodes/NodeGlyph";
import s from "./center.module.css";
import { triggerNames } from "./feed";

const labels: Record<ExecutionSort, string> = {
  workflow: "Workflow",
  status: "Status",
  queued: "Queued",
  duration: "Duration",
};
type Props = {
  rows: WorkspaceRun[];
  baseline?: WorkspaceRun;
  compare: (run: WorkspaceRun) => void;
  inspect: (run: WorkspaceRun) => void;
  sort: ExecutionSort;
  direction: "asc" | "desc";
  sortBy: (key: ExecutionSort) => void;
};

export function RunTable({
  rows,
  baseline,
  compare,
  inspect,
  sort,
  direction,
  sortBy,
}: Props) {
  const zone = usePreferences((state) => state.zone);
  const clock = useMemo(
    () =>
      new Intl.DateTimeFormat(undefined, {
        timeZone: zone || undefined,
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h23",
      }),
    [zone],
  );
  const Arrow = direction === "asc" ? ArrowUp : ArrowDown;
  function heading(key: ExecutionSort) {
    const Icon = key === sort ? Arrow : ArrowUpDown;
    return (
      <TableHead
        aria-sort={
          sort === key
            ? direction === "asc"
              ? "ascending"
              : "descending"
            : "none"
        }
      >
        <button type="button" onClick={() => sortBy(key)}>
          {labels[key]}
          <Icon size={13} />
        </button>
      </TableHead>
    );
  }
  return (
    <>
      <div className={s.mobileSort}>
        <Choice
          aria-label="Sort executions by"
          value={sort}
          onValueChange={(value) => {
            const key = executionSorts.find((key) => key === value);
            if (key) sortBy(key);
          }}
        >
          {executionSorts.map((key) => (
            <ChoiceOption key={key} value={key}>
              {labels[key]}
            </ChoiceOption>
          ))}
        </Choice>
        <Button
          variant="outline"
          size="icon"
          aria-label={
            direction === "asc" ? "Sort descending" : "Sort ascending"
          }
          onClick={() => sortBy(sort)}
        >
          <Arrow />
        </Button>
      </div>
      <Table className={s.table} aria-label="Workflow executions">
        <TableHeader>
          <TableRow>
            {heading("workflow")}
            {heading("status")}
            <TableHead>Trigger</TableHead>
            {heading("queued")}
            {heading("duration")}
            <TableHead>
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((run) => {
            const active = isActiveStatus(run.status);
            const chosen = baseline?.id === run.id;
            const short = run.id.slice(0, 8);
            const ms = run.finishedAt
              ? Date.parse(run.finishedAt) - Date.parse(run.queuedAt)
              : null;
            const same = !baseline || baseline.workflowId === run.workflowId;
            const unavailable = active || chosen || !same;
            return (
              <TableRow key={run.id} data-selected={chosen}>
                <TableCell className={s.identity}>
                  <Link
                    href={`/builder?workflow=${run.workflowId}`}
                    title={`Open ${run.workflowName} in builder`}
                  >
                    {run.workflowName}
                  </Link>
                  <span title={run.id}>
                    v{run.versionNo} ·{" "}
                    {run.retryOf ? "Retry " : run.rerunOf ? "Rerun " : ""}
                    {short}
                  </span>
                </TableCell>
                <TableCell>
                  <StatusBadge status={run.status} variant="inline" />
                </TableCell>
                <TableCell>
                  {run.trigger ? (
                    <span className={s.trigger}>
                      <Glyph kind={run.trigger} />
                      {triggerNames[run.trigger]}
                    </span>
                  ) : (
                    "—"
                  )}
                </TableCell>
                <TableCell>
                  <time
                    dateTime={run.queuedAt}
                    title={displayTime(run.queuedAt, zone)}
                  >
                    {clock.format(Date.parse(run.queuedAt))}
                  </time>
                </TableCell>
                <TableCell
                  title={
                    ms === null ? "In progress" : `${ms.toLocaleString()} ms`
                  }
                >
                  {elapsed(ms)}
                </TableCell>
                <TableCell>
                  <div className={s.rowActions}>
                    <span
                      title={
                        active
                          ? "Compare completed runs"
                          : chosen
                            ? "Selected baseline"
                            : !same
                              ? "Choose a run of the same workflow"
                              : "Compare runs"
                      }
                    >
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={chosen ? "Baseline" : "Compare"}
                        disabled={unavailable}
                        onClick={() => compare(run)}
                      >
                        {chosen ? <Check /> : <Columns2 />}
                      </Button>
                    </span>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Inspect run ${short}`}
                      title="Inspect run"
                      onClick={() => inspect(run)}
                    >
                      <ChevronRight />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </>
  );
}
