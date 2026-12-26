import { expect, test } from "bun:test";
import { compatibleNodes } from "../features/workflow-builder/canvas/connections";
import { example, tile, wire } from "../features/workflow-builder/model/graph";
import { createBuilderStore } from "../features/workflow-builder/stores/builder-store";

const point = { x: 1100, y: 200 };
test("loose output connects to the selected named input as one undoable edit", () => {
  const { getState } = createBuilderStore(example());
  const end = { nodeId: "check", side: "source", port: "no" };
  const choices = compatibleNodes(getState(), end);
  expect(choices.some((c) => c.kind === "manual")).toBe(false);
  const choice = choices.find((c) => c.kind === "join" && c.port === "right");
  expect(choice).toBeDefined();
  const { actions } = getState();
  expect(actions.extend(end, choice, point)).toBe(true);
  const id = getState().selected;
  expect(getState().edges.at(-1)).toEqual(wire("check", id, "no", "right"));
  actions.undo();
  expect(getState().edges).toEqual(example().edges);
  expect(getState().nodes).toHaveLength(4);
  actions.redo();
  expect(getState().nodes).toHaveLength(5);
});
test("dragging backwards respects occupied ports and stale menu choices", () => {
  const draft = example();
  const end = { nodeId: "standard", side: "target", port: "in" };
  expect(compatibleNodes(draft, end)).toEqual([]);
  draft.edges.pop();
  const choices = compatibleNodes(draft, end);
  expect(choices.some((c) => c.kind === "output")).toBe(false);
  const choice = choices.find(
    (c) => c.kind === "condition" && c.port === "yes",
  );
  const { getState } = createBuilderStore(draft);
  const { actions } = getState();
  expect(actions.extend(end, choice, point)).toBe(true);
  expect(getState().edges.at(-1)).toEqual(
    wire(getState().selected, "standard", "yes"),
  );
  const before = getState();
  expect(actions.extend(end, choice, point)).toBe(false);
  expect(getState()).toBe(before);
});
test("rerouting validates the graph without the old edge and preserves input order", () => {
  const draft = example();
  draft.nodes.push(tile("merge", "join", 900, 0));
  draft.edges.push(wire("priority", "join"), wire("standard", "join"));
  const { getState } = createBuilderStore(draft);
  const { actions } = getState();
  const edge = draft.edges[1];
  for (const next of [
    wire("check", "standard", "yes"),
    wire("join", "priority"),
    edge,
  ]) {
    const before = getState();
    expect(actions.reconnect(edge.id, next)).toBe(false);
    expect(getState()).toBe(before);
  }
  const replacement = wire("check", "priority", "no");
  expect(actions.reconnect(edge.id, replacement)).toBe(true);
  expect(getState().edges[1].id).toBe(replacement.id);
  expect(getState().edges.slice(2)).toEqual(draft.edges.slice(2));
  actions.undo();
  expect(getState().edges).toEqual(draft.edges);
});
