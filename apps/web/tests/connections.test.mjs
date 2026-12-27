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

test("keyboard choices reject cycles, occupied inputs and duplicates, allowing a replacement", async () => {
  const { compatibleEndpoints } = await import(
    "../features/workflow-builder/canvas/connections"
  );
  const draft = example();
  const end = { side: "target", nodeId: "priority", port: "in" };
  expect(compatibleEndpoints(draft, end)).toEqual([]);
  const choices = compatibleEndpoints(draft, end, draft.edges[1].id);
  expect(choices.some((c) => c.id === "check" && c.port === "no")).toBe(true);
  expect(choices.some((c) => c.id === "priority")).toBe(false);
  expect(compatibleEndpoints(draft, end, "missing")).toEqual([]);
});
test("disconnect selection removes only wires and undoes in a single edit", () => {
  const draft = example();
  for (const edge of draft.edges.slice(1)) edge.selected = true;
  const { getState } = createBuilderStore(draft);
  const { actions } = getState();
  actions.disconnectSelected();
  expect(getState().edges).toHaveLength(1);
  expect(getState().nodes).toHaveLength(4);
  actions.undo();
  expect(getState().edges).toHaveLength(3);
});
test("obstacles get a clear lane and captions never expose values", async () => {
  const { detour, routingBoxes, outputSummary } = await import(
    "../features/workflow-builder/canvas/edge-routing"
  );
  const points = { sourceX: 0, sourceY: 40, targetX: 550, targetY: 40 };
  expect(detour(points, [], "a", "b")).toBeUndefined();
  const lane = detour(
    points,
    routingBoxes([tile("switch", "c", 140, 0)]),
    "a",
    "b",
  );
  expect(lane[2] < 0 || lane[2] > 104).toBe(true);
  expect(outputSummary({ private: "data" })).toBe("1 field");
  expect(outputSummary(false)).toBe("boolean");
});

test("replacement preserves node identity, custom names and matching connections in one edit", () => {
  const draft = example();
  const { getState } = createBuilderStore(draft);
  const { actions } = getState();
  expect(actions.replaceNode("priority", "manual", 0)).toBe(false);
  expect(actions.replaceNode("priority", "math", 0)).toBe(true);
  const n = getState().nodes[2];
  expect(n.data.kind).toBe("math");
  expect(n.data.label).toBe("Priority order");
  expect(n.position).toEqual(draft.nodes[2].position);
  expect(getState().edges).toEqual(draft.edges);
  actions.undo();
  expect(getState().nodes[2].data).toEqual(draft.nodes[2].data);
  expect(actions.replaceNode("check", "set", 0)).toBe(false);
  expect(actions.replaceNode("check", "set", 2)).toBe(true);
  expect(getState().edges).toHaveLength(1);
  actions.undo();
  expect(getState().edges).toEqual(draft.edges);
});
