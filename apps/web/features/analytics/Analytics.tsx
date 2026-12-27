"use client";
import {
  Button,
  DateTimeField,
  PageHeader,
  ResourceState,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workflow/ui";
import Link from "next/link";
import { useState } from "react";
import { WorkspaceShell } from "../../components/layout/WorkspaceShell";
import { analytics } from "../../lib/api/actions";
import { useApiQuery } from "../../lib/query/useApi";
import { date, interval, outcomes } from "./report";
export default function Analytics() {
  const [end, setEnd] = useState(() => date(Date.now()));
  const [start, setStart] = useState(() => date(Date.now() - 6 * 86400000));
  const range = interval(start, end);
  const q = useApiQuery(
    ["analytics", range],
    () => analytics(range?.from ?? "", range?.until ?? ""),
    { enabled: !!range },
  );
  const days = q.data?.days ?? [],
    stats = outcomes(days);
  const max = Math.max(1, ...days.map((d) => d.total)),
    slow = Math.max(1, ...days.map((d) => d.duration ?? 0));
  return (
    <WorkspaceShell page="Analytics">
      <PageHeader
        title="Analytics"
        className="items-end"
        actionsClassName="items-end [&>label]:grid [&>label]:gap-1.5 [&>label]:text-xs [&>label]:text-muted-foreground [&_input]:text-foreground"
      >
        <label htmlFor="from">
          From · UTC
          <DateTimeField
            type="date"
            id="from"
            value={start}
            onChange={(e) => setStart(e.target.value)}
          />
        </label>
        <label htmlFor="end">
          Through · UTC
          <DateTimeField
            type="date"
            id="end"
            value={end}
            onChange={(e) => setEnd(e.target.value)}
          />
        </label>
        <Button
          variant="outline"
          disabled={!range || q.isFetching}
          onClick={() => void q.refetch()}
        >
          Refresh
        </Button>
      </PageHeader>
      {!range ? (
        <p role="alert">Choose 1–93 consecutive days.</p>
      ) : q.error ? (
        <ResourceState
          state="error"
          title="Could not load analytics. Try Refresh."
        />
      ) : q.isPending ? (
        <ResourceState state="loading" title="Loading run totals…" />
      ) : !days.length ? (
        <ResourceState state="empty" title="No runs queued in this range." />
      ) : (
        <div className="space-y-6 text-sm tabular-nums">
          <dl
            className="grid grid-cols-2 gap-y-4 rounded-lg border bg-card py-4 lg:grid-cols-5"
            aria-label="Run outcomes"
          >
            {(
              ["total", "succeeded", "failed", "active", "cancelled"] as const
            ).map((key) => (
              <div key={key} className="px-4 lg:border-l lg:first:border-0">
                <dt className="text-xs capitalize text-muted-foreground">
                  {key === "total" ? "Total runs" : key}
                </dt>
                <dd className="mt-1 flex flex-wrap items-baseline gap-2 text-xl font-medium">
                  {stats[key].toLocaleString()}
                  {stats.total > 0 &&
                    (key === "succeeded" || key === "failed") && (
                      <span
                        className={
                          key === "succeeded"
                            ? "text-xs text-success"
                            : "text-xs text-destructive"
                        }
                      >
                        {((stats[key] / stats.total) * 100).toFixed(1)}%
                      </span>
                    )}
                </dd>
              </div>
            ))}
          </dl>
          <section>
            <h2 className="font-medium">Activity by queue date</h2>
            <p className="mb-4 text-xs text-muted-foreground">
              Days with activity · Total runs in gray, failures in red · Mean
              time to finish in purple
            </p>
            <Table className="w-full min-w-[470px] text-left">
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Runs / failed</TableHead>
                  <TableHead>Duration</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {days.map((d) => (
                  <TableRow className="border-t" key={d.day}>
                    <th scope="row" className="px-4 py-3 font-normal">
                      {d.day}
                    </th>
                    <TableCell className="w-2/5 pr-5">
                      <div className="flex items-center gap-2">
                        <div className="flex-1">
                          <div
                            className="h-2 rounded bg-muted-foreground/40"
                            style={{ width: `${(100 * d.total) / max}%` }}
                          >
                            <div
                              className="h-full rounded bg-destructive"
                              style={{
                                width: `${(100 * d.failed) / d.total}%`,
                              }}
                            />
                          </div>
                        </div>
                        {d.total} / {d.failed}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <div className="flex-1">
                          <div
                            className="h-2 rounded bg-execution-active"
                            style={{
                              width: `${(100 * (d.duration ?? 0)) / slow}%`,
                            }}
                          />
                        </div>
                        {d.duration === null ? "—" : `${d.duration} ms`}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </section>
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="min-w-0 rounded-lg border bg-card p-4">
              <h2 className="mb-3 font-medium">Most executed workflows</h2>
              {q.data.workflows.map((w) => (
                <div
                  key={w.id}
                  className="flex justify-between gap-2 border-t py-2"
                >
                  <Link
                    className="truncate hover:underline"
                    href={`/builder?workflow=${w.id}`}
                  >
                    {w.name}
                  </Link>
                  <span className="shrink-0">
                    {w.total} runs · {w.failed} failed
                  </span>
                </div>
              ))}
            </section>
            <section className="min-w-0 rounded-lg border bg-card p-4">
              <h2 className="mb-3 font-medium">
                Slowest node types · mean attempt time
              </h2>
              {q.data.nodes.map((n) => (
                <div
                  key={n.kind}
                  className="flex flex-wrap justify-between gap-2 border-t py-2"
                >
                  <strong>{n.kind}</strong>
                  <span>
                    {n.duration} ms · {n.failed} of {n.attempts} failed
                  </span>
                </div>
              ))}
            </section>
          </div>
        </div>
      )}
    </WorkspaceShell>
  );
}
