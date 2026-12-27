import type { ExecutionFilters, RunAnalytics } from "@workflow/contracts";

const dayMs = 86400000;
export type Period = { start: string; end: string };
export const date = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export function recentDays(count: number, now = Date.now()): Period {
  return { start: date(now - (count - 1) * dayMs), end: date(now) };
}

export function interval(start: string, end: string) {
  const a = Date.parse(start),
    b = Date.parse(end);
  if (!(a <= b && b - a < 93 * dayMs) || date(a) !== start || date(b) !== end)
    return;
  return {
    from: new Date(a).toISOString(),
    until: new Date(b + dayMs).toISOString(),
  };
}

export function outcomes(days: RunAnalytics["days"]) {
  const totals = { succeeded: 0, failed: 0, cancelled: 0, total: 0 };
  for (const row of days)
    for (const key of Object.keys(totals) as (keyof typeof totals)[])
      totals[key] += row[key];
  return {
    ...totals,
    active: totals.total - totals.failed - totals.cancelled - totals.succeeded,
  };
}

// The API omits idle days. A missing average is distinct from a zero-ms run.
export function timeline(
  days: RunAnalytics["days"],
  { from, until }: { from: string; until: string },
) {
  const index = new Map(days.map((row) => [row.day, row]));
  const rows = [];
  const stop = Date.parse(until);
  for (let ms = Date.parse(from); ms < stop; ms += dayMs) {
    const day = date(ms);
    const row = index.get(day);
    rows.push({
      day,
      ...outcomes(row ? [row] : []),
      duration: row?.duration ?? null,
    });
  }
  return rows;
}
export type Daily = ReturnType<typeof timeline>[number];

export function elapsed(ms: number | null) {
  if (ms === null) return "—";
  const units = [
    [dayMs, "d"],
    [3600000, "h"],
    [60000, "min"],
    [1000, "s"],
  ] as const;
  for (const [scale, unit] of units) {
    if (ms >= scale) return `${Number((ms / scale).toFixed(2))} ${unit}`;
  }
  return `${Math.round(ms)} ms`;
}

const short = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
const full = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});
export const shortDay = (day: string) => short.format(Date.parse(day));
export const rangeText = ({ start, end }: Period) =>
  full.formatRange(Date.parse(start), Date.parse(end));
export const percent = (value: number, total: number) =>
  total ? `${Number(((100 * value) / total).toFixed(1))}%` : "—";

export function previousPeriod({ start, end }: Period): Period {
  const last = Date.parse(start) - dayMs;
  return {
    start: date(last - (Date.parse(end) - Date.parse(start))),
    end: date(last),
  };
}

export type Params = Record<string, string | string[] | undefined>;
export function readPeriod({ start, end }: Params) {
  if (
    typeof start === "string" &&
    typeof end === "string" &&
    interval(start, end)
  )
    return { start, end };
}

export function executionLink(
  period: Period,
  filters: Pick<ExecutionFilters, "status" | "workflowId" | "trigger"> = {},
) {
  const q = new URLSearchParams({ start: period.start, end: period.end });
  if (filters.trigger) q.set("trigger", filters.trigger);
  if (filters.status) q.set("status", filters.status);
  if (filters.workflowId) q.set("workflowId", filters.workflowId);
  return `/executions?${q}`;
}

export function change(current: number, previous: number) {
  if (previous === 0) return current === 0 ? "0%" : "New";
  const delta = Number((((current - previous) / previous) * 100).toFixed(1));
  return `${delta > 0 ? "+" : ""}${delta}%`;
}

export function successDelta(
  current: ReturnType<typeof outcomes>,
  previous: ReturnType<typeof outcomes>,
) {
  if (!current.total || !previous.total) return "—";
  const delta = Number(
    (
      100 *
      (current.succeeded / current.total - previous.succeeded / previous.total)
    ).toFixed(1),
  );
  return `${delta > 0 ? "+" : ""}${delta} pp`;
}
