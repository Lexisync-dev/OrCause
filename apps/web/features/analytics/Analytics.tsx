"use client";
import { Button, PageHeader, ResourceState } from "@workflow/ui";
import { RefreshCw } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useState } from "react";
import { WorkspaceShell } from "../../components/layout/WorkspaceShell";
import { analytics } from "../../lib/api/actions";
import { useApiQuery } from "../../lib/query/useApi";
import s from "./analytics.module.css";
import { DateFilter } from "./DateFilter";
import { Rankings } from "./Rankings";
import { interval, type Period, recentDays, timeline } from "./report";

const RunCharts = dynamic(() => import("./RunCharts"), {
  loading: () => (
    <ResourceState
      className="min-h-96"
      state="loading"
      title="Drawing charts…"
    />
  ),
});

export default function Analytics() {
  const [view, setView] = useState("runs");
  const [period, setPeriod] = useState<Period>(() => recentDays(7));
  const range = interval(period.start, period.end);
  const q = useApiQuery(
    ["analytics", range],
    () => analytics(range?.from ?? "", range?.until ?? ""),
    { enabled: !!range },
  );
  return (
    <WorkspaceShell page="Analytics">
      <PageHeader title="Analytics" actionsClassName="max-sm:w-full">
        <DateFilter value={period} onApply={setPeriod} />
        <Button
          variant="outline"
          size="icon"
          aria-label="Refresh analytics"
          title="Refresh analytics"
          disabled={!range || q.isFetching}
          onClick={() => void q.refetch()}
        >
          <RefreshCw
            className={q.isFetching ? "motion-safe:animate-spin" : ""}
          />
        </Button>
      </PageHeader>
      {!range ? (
        <p role="alert">Choose 1–93 consecutive days.</p>
      ) : q.isError && !q.data ? (
        <ResourceState state="error" title="Could not load analytics">
          <Button variant="outline" onClick={() => void q.refetch()}>
            Try again
          </Button>
        </ResourceState>
      ) : !q.data ? (
        <ResourceState state="loading" title="Loading analytics…" />
      ) : !q.data.days.length ? (
        <ResourceState
          state="empty"
          title="No runs in this date range"
          description="Choose a different range or run a published workflow."
        >
          <Button asChild variant="outline">
            <Link href="/">Open workflows</Link>
          </Button>
        </ResourceState>
      ) : (
        <div className={s.report}>
          {q.isError && (
            <p role="alert">
              Refresh failed. Showing the last available report.
            </p>
          )}
          <RunCharts
            view={view}
            onView={setView}
            rows={timeline(q.data.days, range)}
          />
          <Rankings workflows={q.data.workflows} nodes={q.data.nodes} />
        </div>
      )}
    </WorkspaceShell>
  );
}
