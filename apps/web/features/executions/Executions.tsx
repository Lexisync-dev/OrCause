"use client";
import { useInfiniteQuery } from "@tanstack/react-query";
import type { ExecutionFilters, WorkspaceRun } from "@workflow/contracts";
import {
  ActionToolbar,
  Button,
  Input,
  NativeSelect,
  NativeSelectOption,
  PageControls,
  PageHeader,
  ResourceState,
  StatusBadge,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workflow/ui";
import { RefreshCw } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { WorkspaceShell } from "../../components/layout/WorkspaceShell";
import { workspaceRuns } from "../../lib/api/actions";
import { isActiveStatus } from "../../lib/executions/run-state";
import { apiMessage, unwrap } from "../../lib/query/client";
import { useWorkflowList } from "../../lib/query/resources";
import { displayTime, usePreferences } from "../../lib/stores/preferences";
import { Comparison } from "./Comparison";
import { ExecutionDetails } from "./ExecutionDetails";
import { dateRange, statistics } from "./feed";

export default function Executions() {
  const [baseline, pick] = useState<WorkspaceRun>();
  const [other, compare] = useState<WorkspaceRun>();
  const [selected, select] = useState<WorkspaceRun>();
  const workflows = useWorkflowList();
  const [workflowId, filter] = useState("");
  const [status, setStatus] = useState<ExecutionFilters["status"]>();
  const [day, setDay] = useState("");
  const [live, setLive] = useState(true);
  const days = usePreferences((s) => s.days);
  const [all, showAll] = useState(false);
  const [now] = useState(Date.now);
  const filters = {
    workflowId,
    status,
    ...(day
      ? dateRange(day)
      : days && !all
        ? { from: new Date(now - days * 86400000).toISOString() }
        : {}),
  };
  const feed = useInfiniteQuery({
    queryKey: ["workspace-runs", filters],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      unwrap(workspaceRuns({ ...filters, before: pageParam })),
    getNextPageParam: (page) => page.next,
    refetchInterval: live ? 5000 : false,
    gcTime: 0,
  });
  const rows = feed.data?.pages.flatMap((p) => p.runs) ?? [];
  const stats = statistics(rows);
  return (
    <WorkspaceShell page="Executions">
      <PageHeader title="Executions">
        <Button
          variant="outline"
          size="sm"
          aria-pressed={live}
          onClick={() => setLive(!live)}
        >
          {live ? "Pause updates" : "Resume updates"}
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          disabled={feed.isFetching}
          aria-label="Refresh executions"
          onClick={() => void feed.refetch()}
        >
          <RefreshCw />
        </Button>
      </PageHeader>
      <ActionToolbar aria-label="Execution filters">
        <NativeSelect
          className="max-w-60"
          aria-label="Workflow"
          value={workflowId}
          onChange={(e) => filter(e.target.value)}
        >
          <NativeSelectOption value="">All workflows</NativeSelectOption>
          {workflows.data?.map((w) => (
            <NativeSelectOption key={w.id} value={w.id}>
              {w.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <NativeSelect
          aria-label="Execution status"
          value={status ?? ""}
          onChange={(e) =>
            setStatus(
              (e.target.value || undefined) as ExecutionFilters["status"],
            )
          }
        >
          <NativeSelectOption value="">All statuses</NativeSelectOption>
          {[
            "queued",
            "running",
            "waiting",
            "succeeded",
            "failed",
            "cancelled",
          ].map((s) => (
            <NativeSelectOption key={s} value={s}>
              {s[0].toUpperCase() + s.slice(1)}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <Input
          className="w-44"
          type="date"
          value={day}
          aria-label="Local execution date"
          onChange={(e) => setDay(e.target.value)}
        />
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            filter("");
            showAll(true);
            setStatus(undefined);
            setDay("");
          }}
        >
          Clear filters
        </Button>
      </ActionToolbar>
      <p className="my-4 text-sm text-muted-foreground">
        {days > 0 && !day && !all && `Last ${days} days · `}
        {rows.length} runs shown · {stats.failed} failed
        {stats.average !== null &&
          ` · Average completed duration ${stats.average.toLocaleString()} ms`}
      </p>
      {feed.error && (
        <ResourceState
          state="error"
          title={apiMessage(
            feed.error,
            "Could not refresh executions. Try again.",
          )}
        />
      )}
      {feed.isPending && (
        <ResourceState state="loading" title="Loading executions…" />
      )}
      {feed.isSuccess && !rows.length && (
        <ResourceState state="empty" title="No executions match these filters.">
          <Button asChild variant="outline">
            <Link href="/">Open workflows</Link>
          </Button>
        </ResourceState>
      )}
      {baseline && (
        <div className="flex items-center justify-between bg-muted p-2 text-sm">
          Compare {baseline.id.slice(0, 8)} with another completed run of{" "}
          {baseline.workflowName}
          <Button variant="ghost" onClick={() => pick(undefined)}>
            Cancel
          </Button>
        </div>
      )}
      {baseline && other && (
        <Comparison a={baseline} b={other} close={() => compare(undefined)} />
      )}
      {rows.length > 0 && (
        <Table aria-label="Workflow executions" className="max-xl:block">
          <TableHeader className="max-xl:sr-only">
            <TableRow>
              {[
                "Workflow",
                "Run",
                "Status",
                "Queued",
                "Duration",
                "Actions",
              ].map((label) => (
                <TableHead
                  key={label}
                  className={
                    label === "Actions" || label === "Duration"
                      ? "text-right"
                      : undefined
                  }
                >
                  {label}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody className="max-xl:block">
            {rows.map((run) => (
              <TableRow
                key={run.id}
                className="max-xl:flex max-xl:flex-wrap max-xl:items-center max-xl:gap-3 max-xl:p-4 max-xl:[&>td]:p-0"
              >
                <ExecutionRow run={run} />
                <TableCell className="text-right max-xl:ml-auto">
                  <ActionToolbar className="justify-end">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => select(run)}
                      aria-label={`Inspect run ${run.id.slice(0, 8)}`}
                    >
                      Inspect
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={
                        isActiveStatus(run.status) ||
                        (!!baseline &&
                          (baseline.workflowId !== run.workflowId ||
                            baseline.id === run.id))
                      }
                      onClick={() => (baseline ? compare(run) : pick(run))}
                    >
                      {baseline?.id === run.id ? "Baseline" : "Compare"}
                    </Button>
                  </ActionToolbar>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {feed.hasNextPage && (
        <PageControls
          label="Execution history"
          loaded={rows.length}
          busy={feed.isFetching}
          onMore={() => void feed.fetchNextPage()}
          moreLabel="Load older executions"
        />
      )}
      {selected && (
        <ExecutionDetails run={selected} close={() => select(undefined)} />
      )}
    </WorkspaceShell>
  );
}
function ExecutionRow({ run }: { run: WorkspaceRun }) {
  const zone = usePreferences((s) => s.zone);
  return (
    <>
      <TableCell className="min-w-0 max-xl:w-full">
        <Link
          className="block max-w-64 truncate font-medium hover:underline"
          href={`/builder?workflow=${run.workflowId}`}
        >
          {run.workflowName}
        </Link>
      </TableCell>
      <TableCell className="text-muted-foreground">
        v{run.versionNo} · {run.id.slice(0, 8)}
      </TableCell>
      <TableCell>
        <StatusBadge status={run.status} />
      </TableCell>
      <TableCell>
        <time className="w-44 text-muted-foreground" dateTime={run.queuedAt}>
          {displayTime(run.queuedAt, zone)}
        </time>
      </TableCell>
      <TableCell className="text-right">
        {run.finishedAt
          ? `${(Date.parse(run.finishedAt) - Date.parse(run.queuedAt)).toLocaleString()} ms`
          : "—"}
      </TableCell>
    </>
  );
}
