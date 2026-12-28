import { expect, test } from "bun:test";
import { destination, grouped } from "../features/notifications/notices";

test("inbox groups urgent items first within each day and opens the referenced version", () => {
  const base = { workflowId: "a", at: "2026-01-01T00:00:00Z" };
  const binding = {
    ...base,
    node: "x y",
    version: 1,
    severity: "error",
    latest: false,
  };
  const run = { ...base, run: "b", severity: "info" };
  expect(grouped([run, binding], "UTC").map((g) => g.severity)).toEqual([
    "error",
    "info",
  ]);
  expect(destination(binding)).toBe("/versions?workflow=a&version=1&node=x+y");
  expect(destination(run)).toBe("/executions?run=b&owner=a");
  expect(destination({})).toBe("/credentials");
});
