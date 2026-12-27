import { expect, test } from "bun:test";
import {
  elapsed,
  interval,
  outcomes,
  percent,
  recentDays,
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
