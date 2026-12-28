import { expect, test } from "bun:test";
import {
  change,
  elapsed,
  executionLink,
  interval,
  outcomes,
  percent,
  previousPeriod,
  readPeriod,
  recentDays,
  successDelta,
  timeline,
} from "../features/analytics/report";

test("UTC report includes the last date and limits ranges", () => {
  expect(interval("2024-02-29", "2024-02-29").until).toBe(
    "2024-03-01T00:00:00.000Z",
  );
  expect(interval("2024-01-01", "2024-09-01")).toBeUndefined();
  expect(
    outcomes([{ total: 8, failed: 2, cancelled: 1, succeeded: 4 }]).active,
  ).toBe(1);
});

test("the timeline includes idle UTC days without adding duration samples", () => {
  const period = recentDays(4, Date.parse("2026-01-02T00:01:00Z"));
  expect(period).toEqual({ start: "2025-12-30", end: "2026-01-02" });
  const range = interval(period.start, period.end);
  const runs = [
    {
      day: "2026-01-02",
      total: 2,
      succeeded: 0,
      cancelled: 0,
      failed: 0,
      duration: null,
    },
    {
      day: "2025-12-31",
      total: 5,
      succeeded: 3,
      cancelled: 1,
      failed: 1,
      duration: 0,
    },
  ];
  const rows = timeline(runs, range);
  expect(rows.map((r) => r.day)).toEqual([
    "2025-12-30",
    "2025-12-31",
    "2026-01-01",
    "2026-01-02",
  ]);
  expect(rows.map((r) => r.duration)).toEqual([null, 0, null, null]);
  expect(rows.map((r) => r.total)).toEqual([0, 5, 0, 2]);
  expect(outcomes(rows)).toEqual({
    total: 7,
    active: 2,
    succeeded: 3,
    cancelled: 1,
    failed: 1,
  });
});

test("date filters respect the inclusive 93-day limit and reject invalid input", () => {
  expect(timeline([], interval("2024-01-01", "2024-04-02"))).toHaveLength(93);
  expect(interval("2024-01-01", "2024-04-03")).toBeUndefined();
  expect(interval("2026-02-29", "2026-03-01")).toBeUndefined();
  expect(interval("2026-06-02", "2026-06-01")).toBeUndefined();
  expect(interval("", "")).toBeUndefined();
});
test("analytics formatting distinguishes missing, short and long durations", () => {
  expect(elapsed(null)).toBe("—");
  expect(elapsed(0)).toBe("0 ms");
  expect(elapsed(1250)).toBe("1.25 s");
  expect(elapsed(90000)).toBe("1.5 min");
  expect(elapsed(7200000)).toBe("2 h");
  expect(elapsed(86400000)).toBe("1 d");
  expect(percent(0, 0)).toBe("—");
  expect(percent(1, 3)).toBe("33.3%");
});

test("previous UTC windows align by day through leap days and year boundaries", () => {
  expect(previousPeriod({ start: "2024-03-01", end: "2024-03-02" })).toEqual({
    start: "2024-02-28",
    end: "2024-02-29",
  });
  expect(previousPeriod({ start: "2026-01-01", end: "2026-01-01" })).toEqual({
    start: "2025-12-31",
    end: "2025-12-31",
  });
  const period = recentDays(93, Date.parse("2026-01-05"));
  const prior = previousPeriod(period);
  const rows = timeline([], interval(prior.start, prior.end));
  expect(rows).toHaveLength(93);
  expect(interval(prior.start, prior.end).until).toBe(
    interval(period.start, period.end).from,
  );
});

test("comparison keeps empty periods distinct from a real zero rate", () => {
  const report = (total, succeeded) =>
    outcomes([{ total, succeeded, failed: total - succeeded, cancelled: 0 }]);
  expect(successDelta(report(0, 0), report(1, 0))).toBe("—");
  expect(successDelta(report(4, 3), report(4, 2))).toBe("+25 pp");
  expect(successDelta(report(4, 0), report(4, 2))).toBe("-50 pp");
  expect(change(42, 0)).toBe("New");
  expect(change(0, 0)).toBe("0%");
  expect(change(0, 5)).toBe("-100%");
  expect(change(5, 4)).toBe("+25%");
});

test("chart destinations preserve the chosen UTC period and reject ambiguous dates", () => {
  const period = { start: "2024-02-29", end: "2024-02-29" };
  const target = executionLink(period, { status: "finished" });
  expect(target).toBe(
    "/executions?start=2024-02-29&end=2024-02-29&status=finished",
  );
  expect(
    readPeriod(
      Object.fromEntries(new URL(target, "http://localhost").searchParams),
    ),
  ).toEqual(period);
  expect(readPeriod({ ...period, start: [period.start] })).toBeUndefined();
  expect(readPeriod({ ...period, end: "2024-02-30" })).toBeUndefined();
});
