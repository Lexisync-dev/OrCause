import { expect, test } from "bun:test";
import { definitions } from "@workflow/node-definitions";
import { visibleProperty } from "@workflow/node-forms";

test("schema visibility keeps hidden values and follows HTTP methods and wait mode", () => {
  const keys = (kind, config) =>
    definitions[kind].properties
      .filter((p) => visibleProperty(p, config))
      .map((p) => p.key);
  expect(keys("wait", { mode: "duration" })).toEqual([
    "mode",
    "amount",
    "unit",
  ]);
  expect(keys("wait", { mode: "until" })).toEqual(["mode", "until"]);
  expect(keys("httpRequest", { method: "GET" })).not.toContain("value");
  expect(keys("httpRequest", { method: "POST" })).toContain("value");
});

test("header rows preserve spelling and reject duplicates before serialization", async () => {
  const { serializeHeaders } = await import(
    "../features/workflow-builder/inspector/ResponseHeaders"
  );
  const row = { key: "X-Workflow-Stage", value: "ready" };
  expect(JSON.parse(serializeHeaders([row]))).toEqual({
    "X-Workflow-Stage": "ready",
  });
  expect(serializeHeaders([row, row])).toBeUndefined();
  expect(
    serializeHeaders([row, { ...row, key: "x-workflow-stage" }]),
  ).toBeUndefined();
  expect(serializeHeaders([{ key: "Other", value: "a" }])).toBeUndefined();
});
