"use client";
import { useInfiniteQuery } from "@tanstack/react-query";
import {
  type ExecutionFilters,
  type ExecutionSort,
  executionTriggers,
  type WorkspaceRun,
} from "@workflow/contracts";
import {
  ActionToolbar,
  Button,
  Choice,
  ChoiceOption,
  DateTimeField,
  FieldPicker,
  PageControls,
  PageHeader,
  ResourceState,
} from "@workflow/ui";
import { ChartColumn, Pause, Play, RefreshCw, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useContentTransition } from "../../components/shared/useContentTransition";
import { workspaceRuns } from "../../lib/api/actions";
import { apiMessage, unwrap } from "../../lib/query/client";
import { useWorkflowList } from "../../lib/query/resources";
import { usePreferences } from "../../lib/stores/preferences";
import { DateFilter } from "../analytics/DateFilter";
import {
  elapsed,
  executionLink,
  interval,
  type Period,
} from "../analytics/report";
import { Comparison } from "./Comparison";
import s from "./center.module.css";
import { ExecutionDetails } from "./ExecutionDetails";
import { dateRange, statistics, statuses, triggerNames } from "./feed";
import { RunTable } from "./RunTable";

export default function Executions({
  initialPeriod,
  initialFilters,
}: {
  initialPeriod?: Period;
  initialFilters: ExecutionFilters;
}) {
  const [period, setPeriod] = useState(initialPeriod);
  const [baseline, pick] = useState<WorkspaceRun>();
  const comparison = useContentTransition<HTMLDivElement>(baseline?.id);
  const [other, compare] = useState<WorkspaceRun>();
  const [selected, select] = useState<WorkspaceRun>();
  const workflows = useWorkflowList();
  const [filters, setFilters] = useState<ExecutionFilters>(initialFilters);
  const [day, setDay] = useState("");
  const [live, setLive] = useState(true);
  const days = usePreferences((state) => state.days);
  const [all, showAll] = useState(false);
  const [now] = useState(Date.now);
  const windowDays = days && !all && !day && !period ? days : 0;
  const query = {
    ...filters,
    ...(period
      ? interval(period.start, period.end)
      : day
        ? dateRange(day)
        : windowDays
          ? { from: new Date(now - days * 86400000).toISOString() }
          : {}),
  };
  const feed = useInfiniteQuery({
    queryKey: ["workspace-runs", query],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      unwrap(workspaceRuns({ ...query, before: pageParam })),
    getNextPageParam: (page) => page.next,
    refetchInterval: live ? 5000 : false,
    gcTime: 0,
  });
  const rows = feed.data?.pages.flatMap((page) => page.runs) ?? [];
  const stats = statistics(rows);
  const sort = filters.sort ?? "queued",
    direction = filters.direction ?? "desc";
  function sortBy(next: ExecutionSort) {
    const asc =
      next === sort
        ? direction === "desc"
        : next === "workflow" || next === "status";
    setFilters({ ...filters, sort: next, direction: asc ? "asc" : "desc" });
  }
  function updateFilters(next: ExecutionFilters, nextPeriod = period) {
    setFilters(next);
    setPeriod(nextPeriod);
    if (nextPeriod)
      window.history.replaceState(null, "", executionLink(nextPeriod, next));
  }
  function reset() {
    if (
      period ||
      initialFilters.workflowId ||
      initialFilters.status ||
      initialFilters.trigger
    )
      window.history.replaceState(null, "", "/executions");
    setPeriod(undefined);
    setFilters({});
    setDay("");
    showAll(true);
  }
  return (
    <>
      <PageHeader title="Executions">
        <Button variant="ghost" asChild>
          <Link
            href={
              period
                ? `/analytics?${new URLSearchParams(period)}`
                : "/analytics"
            }
          >
            <ChartColumn />
            Analytics
          </Link>
        </Button>
        <Button
          variant="outline"
          aria-label={live ? "Pause updates" : "Resume updates"}
          aria-pressed={live}
          title={
            live
              ? "Updates every 5 seconds · Pause"
              : "Resume automatic updates"
          }
          onClick={() => setLive(!live)}
        >
          <span className={s.live} data-live={live} />
          {live ? "Live" : "Paused"}
          {live ? <Pause /> : <Play />}
        </Button>
        <Button
          variant="outline"
          size="icon"
          title="Refresh executions"
          disabled={feed.isFetching}
          aria-label="Refresh executions"
          onClick={() => void feed.refetch()}
        >
          <RefreshCw />
        </Button>
      </PageHeader>
      <div className={s.center}>
        <ActionToolbar
          variant="filters"
          aria-label="Execution filters"
          className={s.filters}
        >
          <FieldPicker
            label="Workflow"
            value={filters.workflowId ?? ""}
            onValueChange={(workflowId) =>
              updateFilters({ ...filters, workflowId: workflowId || undefined })
            }
            options={[
              { value: "", label: "All workflows" },
              ...(workflows.data ?? []).map((w) => ({
                value: w.id,
                label: w.name,
              })),
            ]}
          />
          <Choice
            aria-label="Execution status"
            value={filters.status ?? ""}
            onValueChange={(status) =>
              updateFilters({
                ...filters,
                status: statuses.find((s) => s === status),
              })
            }
          >
            <ChoiceOption value="">All statuses</ChoiceOption>
            {statuses.map((key) => (
              <ChoiceOption key={key} value={key}>
                {key === "finished"
                  ? "All finished"
                  : key === "active"
                    ? "All active"
                    : key[0].toUpperCase() + key.slice(1)}
              </ChoiceOption>
            ))}
          </Choice>
          <Choice
            aria-label="Trigger type"
            value={filters.trigger ?? ""}
            onValueChange={(trigger) =>
              updateFilters({
                ...filters,
                trigger: executionTriggers.find((k) => k === trigger),
              })
            }
          >
            <ChoiceOption value="">All triggers</ChoiceOption>
            {executionTriggers.map((key) => (
              <ChoiceOption key={key} value={key}>
                {triggerNames[key]}
              </ChoiceOption>
            ))}
          </Choice>
          {period ? (
            <DateFilter
              value={period}
              onApply={(next) => updateFilters(filters, next)}
            />
          ) : (
            <DateTimeField
              type="date"
              value={day}
              aria-label="Local execution date"
              title="Queue date in device time"
              onChange={(e) => setDay(e.target.value)}
            />
          )}
          <Button
            variant="ghost"
            onClick={reset}
            aria-label="Clear filters"
            title="Clear filters"
          >
            <RotateCcw />
            Reset
          </Button>
        </ActionToolbar>
        {workflows.isError && (
          <Button variant="outline" onClick={() => void workflows.refetch()}>
            Retry workflow lookup
          </Button>
        )}
        {feed.error && (
          <ResourceState
            state="error"
            title={apiMessage(feed.error, "Could not refresh executions.")}
          >
            <Button variant="outline" onClick={() => void feed.refetch()}>
              Try again
            </Button>
          </ResourceState>
        )}
        {feed.isPending && (
          <ResourceState state="loading" title="Loading executions…" />
        )}
        {feed.isSuccess && !rows.length && (
          <ResourceState
            state="empty"
            title="No matching executions"
            description="Clear the filters or run a published workflow."
          >
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={reset}>
                Clear filters
              </Button>
              <Button asChild>
                <Link href="/">Open workflows</Link>
              </Button>
            </div>
          </ResourceState>
        )}
        {baseline && (
          <div ref={comparison} className={s.compare}>
            <span>
              Compare {baseline.id.slice(0, 8)} with another completed run of{" "}
              {baseline.workflowName}
            </span>
            <Button size="sm" variant="ghost" onClick={() => pick(undefined)}>
              Cancel
            </Button>
          </div>
        )}
        {baseline && other && (
          <Comparison a={baseline} b={other} close={() => compare(undefined)} />
        )}
        {!!rows.length && (
          <>
            <div className={s.summary}>
              <span>{rows.length} loaded</span>
              <span>{stats.failed} failed</span>
              {stats.average !== null && (
                <span title="Mean queue-to-finish time for loaded completed runs">
                  {elapsed(stats.average)} avg.
                </span>
              )}
              {!!windowDays && <span>Last {windowDays} days</span>}
            </div>
            <RunTable
              rows={rows}
              baseline={baseline}
              compare={(run) => (baseline ? compare(run) : pick(run))}
              inspect={select}
              sort={sort}
              direction={direction}
              sortBy={sortBy}
            />
          </>
        )}
        {feed.hasNextPage && (
          <PageControls
            label="Execution history"
            loaded={rows.length}
            busy={feed.isFetching}
            onMore={() => void feed.fetchNextPage()}
            moreLabel="Load more executions"
          />
        )}
      </div>
      {selected && (
        <ExecutionDetails run={selected} close={() => select(undefined)} />
      )}
    </>
  );
}
