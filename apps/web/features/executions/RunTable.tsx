import { useVirtualizer } from "@tanstack/react-virtual";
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
import { useLayoutEffect, useMemo, useRef } from "react";
import {
  isActiveStatus,
  isBulkActionable,
} from "../../lib/executions/run-state";
import { displayTime, usePreferences } from "../../lib/stores/preferences";
import { elapsed } from "../analytics/report";
import { Glyph } from "../workflow-builder/nodes/NodeGlyph";
import s from "./center.module.css";
import { triggerNames } from "./feed";
import type { Column } from "./views";

const labels: Record<ExecutionSort, string> = {
  workflow: "Workflow",
  status: "Status",
  queued: "Queued",
  duration: "Duration",
};
type Props = {
  rows: WorkspaceRun[];
  hidden: Column[];
  checked: Set<string>;
  choose: (ids: Set<string>) => void;
  baseline?: WorkspaceRun;
  compare: (run: WorkspaceRun) => void;
  inspect: (run: WorkspaceRun) => void;
  sort: ExecutionSort;
  direction: "asc" | "desc";
  sortBy: (key: ExecutionSort) => void;
};

export function RunTable({
  rows,
  hidden,
  checked,
  choose,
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

  const host = useRef<HTMLDivElement>(null);
  const keyFor = useMemo(() => (index: number) => rows[index].id, [rows]);
  const virtual = useVirtualizer({
    count: rows.length,
    getScrollElement: () =>
      host.current?.querySelector<HTMLDivElement>(
        '[data-slot="table-container"]',
      ) ?? null,
    estimateSize: () => 62,
    getItemKey: keyFor,
    overscan: 6,
  });
  const items = virtual.getVirtualItems();
  const anchor = useRef<{ id: string; offset: number }>(undefined);
  useLayoutEffect(() => {
    const scroller = virtual.scrollElement;
    if (!scroller) return;
    const prev = anchor.current;
    if (prev && scroller.scrollTop > 0) {
      const index = rows.findIndex((r) => r.id === prev.id);
      if (index >= 0) {
        const pos = virtual.getOffsetForIndex(index, "start");
        if (pos) scroller.scrollTop = pos[0] + prev.offset;
      }
    }
    function remember() {
      const item = virtual.getVirtualItemForOffset(scroller?.scrollTop ?? 0);
      anchor.current =
        item && scroller
          ? {
              id: rows[item.index]?.id,
              offset: scroller.scrollTop - item.start,
            }
          : undefined;
    }
    remember();
    scroller.addEventListener("scroll", remember);
    return () => scroller.removeEventListener("scroll", remember);
  }, [rows, virtual, virtual.scrollElement]);
  const eligible = rows.filter((r) => isBulkActionable(r.status));
  const selected = eligible.filter((r) => checked.has(r.id)).length;
  const all = selected === eligible.length;
  function spacer(height: number) {
    return height > 0 ? (
      <tr aria-hidden className={s.spacer}>
        <td style={{ height }} colSpan={6 - hidden.length} />
      </tr>
    ) : null;
  }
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
      <div className={s.viewport} ref={host}>
        <Table
          className={s.table}
          aria-rowcount={rows.length + 1}
          aria-label="Workflow executions"
        >
          <TableHeader>
            <TableRow>
              <TableHead>
                <div className="flex items-center gap-3">
                  {eligible.length > 0 && (
                    <input
                      type="checkbox"
                      aria-label="Select active and failed runs"
                      title="Select loaded runs for cancellation or retry"
                      ref={(input) => {
                        if (input) input.indeterminate = selected > 0 && !all;
                      }}
                      checked={all}
                      onChange={() =>
                        choose(new Set(all ? [] : eligible.map((r) => r.id)))
                      }
                    />
                  )}
                  <button type="button" onClick={() => sortBy("workflow")}>
                    Workflow{" "}
                    {sort === "workflow" ? (
                      <Arrow size={13} />
                    ) : (
                      <ArrowUpDown size={13} />
                    )}
                  </button>
                </div>
              </TableHead>
              {heading("status")}
              {!hidden.includes("Trigger") && <TableHead>Trigger</TableHead>}
              {!hidden.includes("Queued") && heading("queued")}
              {!hidden.includes("Duration") && heading("duration")}
              <TableHead>
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {spacer(items[0]?.start ?? 0)}
            {items.map((item) => {
              const run = rows[item.index];
              const active = isActiveStatus(run.status);
              const actionable = isBulkActionable(run.status);
              const chosen = baseline?.id === run.id;
              const short = run.id.slice(0, 8);
              const ms = run.finishedAt
                ? Date.parse(run.finishedAt) - Date.parse(run.queuedAt)
                : null;
              const same = !baseline || baseline.workflowId === run.workflowId;
              const unavailable = active || chosen || !same;
              return (
                <TableRow
                  data-index={item.index}
                  ref={virtual.measureElement}
                  aria-rowindex={item.index + 2}
                  key={run.id}
                  data-selected={chosen || (actionable && checked.has(run.id))}
                >
                  <TableCell
                    className={s.identity}
                    data-selectable={!!eligible.length || undefined}
                  >
                    {actionable && (
                      <input
                        type="checkbox"
                        aria-label={`Select run ${short}`}
                        title={
                          active
                            ? "Select for cancellation"
                            : "Select for retry"
                        }
                        checked={checked.has(run.id)}
                        onChange={(e) => {
                          const ids = new Set(checked);
                          if (e.target.checked) ids.add(run.id);
                          else ids.delete(run.id);
                          choose(ids);
                        }}
                      />
                    )}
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
                  {!hidden.includes("Trigger") && (
                    <TableCell className={s.origin}>
                      {run.trigger ? (
                        <span className={s.trigger}>
                          <Glyph kind={run.trigger} />
                          {triggerNames[run.trigger]}
                        </span>
                      ) : (
                        "—"
                      )}
                    </TableCell>
                  )}
                  {!hidden.includes("Queued") && (
                    <TableCell className={s.queued}>
                      <time
                        dateTime={run.queuedAt}
                        title={displayTime(run.queuedAt, zone)}
                      >
                        {clock.format(Date.parse(run.queuedAt))}
                      </time>
                    </TableCell>
                  )}
                  {!hidden.includes("Duration") && (
                    <TableCell
                      className={s.duration}
                      title={
                        ms === null
                          ? "In progress"
                          : `${ms.toLocaleString()} ms`
                      }
                    >
                      {elapsed(ms)}
                    </TableCell>
                  )}
                  <TableCell className={s.actions}>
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
            {spacer(virtual.getTotalSize() - (items.at(-1)?.end ?? 0))}
          </TableBody>
        </Table>
      </div>
    </>
  );
}
