"use client";
import { Button, PageHeader, ResourceState } from "@workflow/ui";
import { GitCompareArrows, RefreshCw } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { WorkspaceShell } from "../../components/layout/WorkspaceShell";
import { analytics } from "../../lib/api/actions";
import { useApiQuery } from "../../lib/query/useApi";
import s from "./analytics.module.css";
import { DateFilter } from "./DateFilter";
import { PeriodComparison } from "./PeriodComparison";
import { Rankings } from "./Rankings";
import {
  interval,
  type Period,
  previousPeriod,
  recentDays,
  timeline,
} from "./report";

const RunCharts = dynamic(() => import("./RunCharts"), {
  loading: () => (
    <ResourceState
      className="min-h-96"
      state="loading"
      title="Drawing charts…"
    />
  ),
});

export default function Analytics({
  period = recentDays(7),
  view,
  compare,
}: {
  period?: Period;
  view: string;
  compare: boolean;
}) {
  const router = useRouter();

  const range = interval(period.start, period.end);
  const previous = previousPeriod(period);
  const prior = interval(previous.start, previous.end);
  const comparison = useApiQuery(
    ["analytics", prior],
    () => analytics(prior?.from ?? "", prior?.until ?? ""),
    { enabled: compare && !!prior },
  );
  function update(next: Period, tab: string, comparison: boolean) {
    const query = new URLSearchParams(next);
    if (tab !== "runs") query.set("view", tab);
    if (comparison) query.set("compare", "1");
    router.replace(`/analytics?${query}`, { scroll: false });
  }
  const q = useApiQuery(
    ["analytics", range],
    () => analytics(range?.from ?? "", range?.until ?? ""),
    { enabled: !!range },
  );
  return (
    <WorkspaceShell page="Analytics">
      <PageHeader title="Analytics" actionsClassName="max-sm:w-full">
        <DateFilter
          value={period}
          onApply={(next) => update(next, view, compare)}
        />
        <Button
          variant={compare ? "secondary" : "outline"}
          aria-pressed={compare}
          aria-label="Compare previous period"
          title="Compare with the preceding UTC period"
          onClick={() => update(period, view, !compare)}
        >
          <GitCompareArrows />
          <span className="max-sm:hidden">Compare</span>
        </Button>
        <Button
          variant="outline"
          size="icon"
          aria-label="Refresh analytics"
          title="Refresh analytics"
          disabled={
            !range || q.isFetching || (compare && comparison.isFetching)
          }
          onClick={() => {
            void q.refetch();
            if (compare) void comparison.refetch();
          }}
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
      ) : (
        <div className={s.report}>
          {compare &&
            (comparison.isError ? (
              <p role="alert">
                Previous period unavailable.{" "}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void comparison.refetch()}
                >
                  Try again
                </Button>
              </p>
            ) : comparison.data ? (
              <PeriodComparison
                days={q.data.days}
                prior={comparison.data.days}
                previous={previous}
              />
            ) : (
              <p role="status">Loading previous period…</p>
            ))}
          {q.isError && (
            <p role="alert">
              Refresh failed. Showing the last available report.
            </p>
          )}
          {!q.data.days.length ? (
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
            <>
              <RunCharts
                view={view}
                onView={(tab) => update(period, tab, compare)}
                previous={
                  compare && prior && comparison.data && !comparison.isError
                    ? timeline(comparison.data.days, prior)
                    : undefined
                }
                rows={timeline(q.data.days, range)}
              />
              <Rankings
                workflows={q.data.workflows}
                nodes={q.data.nodes}
                period={period}
                previous={
                  compare && !comparison.isError
                    ? comparison.data?.nodes
                    : undefined
                }
              />
            </>
          )}
        </div>
      )}
    </WorkspaceShell>
  );
}
