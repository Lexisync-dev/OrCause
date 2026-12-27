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

test("autosave updates the parameter baseline from the submitted revision only", async () => {
  const { createBuilderStore } = await import(
    "../features/workflow-builder/stores/builder-store"
  );
  const { example } = await import("../features/workflow-builder/model/graph");
  const { getState } = createBuilderStore(example());
  const { actions } = getState();
  const data = getState().nodes[1].data;
  const write = (field) =>
    actions.updateSelected({ ...data, config: { ...data.config, field } });
  write("submitted");
  const complete = actions.beginAutosave();
  write("later");
  complete("Order");
  expect(getState().savedNodes[1].data.config.field).toBe("submitted");
  expect(getState().nodes[1].data.config.field).toBe("later");
  actions.markSaved("Order");
  actions.undo();
  expect(getState().savedNodes[1].data.config.field).toBe("later");
});
