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
  SearchField,
  toast,
} from "@workflow/ui";
import { ChartColumn, Pause, Play, RefreshCw, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useContentTransition } from "../../components/shared/useContentTransition";
import { workspaceRuns } from "../../lib/api/actions";
import { isBulkActionable } from "../../lib/executions/run-state";
import { apiMessage, unwrap } from "../../lib/query/client";
import { useWorkflowList } from "../../lib/query/resources";
import { usePreferences } from "../../lib/stores/preferences";
import { DateFilter } from "../analytics/DateFilter";
import { elapsed, interval } from "../analytics/report";
import { BulkActions } from "./BulkActions";
import { Comparison } from "./Comparison";
import s from "./center.module.css";
import { ExecutionDetails } from "./ExecutionDetails";
import { dateRange, statistics, statuses, triggerNames } from "./feed";
import { RunTable } from "./RunTable";
import { ViewTools } from "./ViewTools";
import {
  preferences,
  type RunRef,
  readView,
  type View,
  viewUrl,
} from "./views";

const storage = "workflow:execution-views:v1";
export default function Executions({ initial }: { initial: View }) {
  const [period, setPeriod] = useState(initial.period);
  const [saved, save] = useState(() => preferences("{}"));
  const [selection, setSelection] = useState({
    key: "",
    ids: new Set<string>(),
  });
  const [search, type] = useState(initial.filters.search ?? "");
  const [daysOverride, setDays] = useState(initial.days);
  useEffect(() => {
    try {
      save(preferences(localStorage.getItem(storage) ?? "{}"));
    } catch {
      toast.warning("Saved views are unavailable.");
    }
  }, []);
  function persist(next: typeof saved) {
    save(next);
    try {
      localStorage.setItem(storage, JSON.stringify(next));
    } catch {
      toast.warning(
        "Changes apply until reload. Browser storage is unavailable.",
      );
    }
  }
  const [baseline, pick] = useState<WorkspaceRun>();
  const comparison = useContentTransition<HTMLDivElement>(baseline?.id);
  const [other, compare] = useState<WorkspaceRun>();
  const [selected, select] = useState<RunRef | undefined>(initial.run);
  const workflows = useWorkflowList();
  const [filters, setFilters] = useState<ExecutionFilters>(initial.filters);
  const [day, setDay] = useState(initial.day ?? "");
  const defaultLive = usePreferences((s) => s.liveUpdates);
  const [overrideLive, setLive] = useState<boolean>();
  const live = overrideLive ?? defaultLive;
  const defaultDays = usePreferences((state) => state.days);
  const days = daysOverride ?? defaultDays;
  const view = { filters, day, period, days };
  const url = viewUrl(view);
  useEffect(() => {
    const timeout = setTimeout(
      () =>
        setFilters((prev) =>
          (prev.search ?? "") === search.trim()
            ? prev
            : { ...prev, search: search.trim() || undefined },
        ),
      260,
    );
    return () => clearTimeout(timeout);
  }, [search]);
  const checked = selection.key === url ? selection.ids : new Set<string>();
  function choose(ids: Set<string>) {
    setSelection({ key: url, ids });
  }
  const address = viewUrl({ ...view, run: selected });
  useEffect(() => {
    if (
      location.pathname === "/executions" &&
      location.pathname + location.search !== address
    )
      window.history.replaceState(null, "", address);
  }, [address]);
  const [now] = useState(Date.now);
  const windowDays = days && !day && !period ? days : 0;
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
  const rows = useMemo(
    () => feed.data?.pages.flatMap((page) => page.runs) ?? [],
    [feed.data],
  );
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
  }
  function apply(next: View) {
    setPeriod(next.period);
    setFilters(next.filters);
    setDay(next.day ?? "");
    type(next.filters.search ?? "");
    setDays(next.days);
    pick(undefined);
    compare(undefined);
  }
  function reset() {
    apply({ filters: {}, days: 0 });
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
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <SearchField
            label="Search executions"
            placeholder="Workflow name or run ID"
            className="min-w-40 flex-1"
            maxLength={100}
            value={search}
            onChange={(event) => type(event.target.value)}
          />
          <ViewTools
            url={url}
            {...saved}
            update={persist}
            apply={(p) => {
              apply(
                readView(
                  Object.fromEntries(
                    new URL(p.url, location.origin).searchParams,
                  ),
                ),
              );
              persist({ ...saved, hidden: p.hidden });
            }}
          />
        </div>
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
        {(filters.nodeKind || filters.nodeKey || filters.attempt) && (
          <div className={s.compare}>
            <span>
              Node · {filters.nodeKind} {filters.nodeKey} ·{" "}
              {filters.attempt === "failed"
                ? "failed attempts"
                : filters.attempt === "retry"
                  ? "retry attempts"
                  : "finished attempts"}
            </span>
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                updateFilters({
                  ...filters,
                  nodeKind: undefined,
                  nodeKey: undefined,
                  attempt: undefined,
                })
              }
            >
              Remove node filter
            </Button>
          </div>
        )}
        <BulkActions
          runs={rows.filter(
            (r) => checked.has(r.id) && isBulkActionable(r.status),
          )}
          clear={() => choose(new Set())}
        />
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
              key={url}
              hidden={saved.hidden}
              checked={checked}
              choose={choose}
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
        <ExecutionDetails
          run={{
            ...selected,
            workflowName:
              workflows.data?.find((w) => w.id === selected.workflowId)?.name ??
              "Execution details",
          }}
          close={() => select(undefined)}
        />
      )}
    </>
  );
}
