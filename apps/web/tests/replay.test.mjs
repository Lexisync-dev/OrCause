import { expect, test } from "bun:test";
import {
  longestStep,
  replayFrame,
} from "../features/workflow-builder/execution-panel/replay";

test("replay projects a prefix without changing results or another execution", () => {
  const result = {
    status: "succeeded",
    attempts: [
      { nodeKey: "a", durationMs: 10 },
      { nodeKey: "a", durationMs: 40 },
    ],
    output: { a: {} },
  };
  const replay = { result, index: 0 };
  expect(replayFrame(result, replay).attempts).toHaveLength(1);
  expect(replayFrame(result, replay).output).toBeNull();
  expect(replayFrame({ ...result }, replay).attempts).toHaveLength(2);
  expect(replayFrame(result, { result, index: 1 })).toBe(result);
  expect(longestStep(result.attempts)).toBe(1);
  expect(longestStep([{}, { durationMs: 0 }])).toBe(-1);
  const active = { ...result, status: "waiting" };
  expect(replayFrame(active, { result: active, index: 0 })).toBe(active);
});
test("layout animation interpolates only known, stationary nodes without editing the draft", async () => {
  const { layoutFrame } = await import(
    "../features/workflow-builder/canvas/CanvasTransitions"
  );
  const nodes = [
    { id: "a", position: { x: 40, y: 20 } },
    { id: "b", dragging: true, position: { x: 80, y: 40 } },
  ];
  const start = new Map([
    ["a", { x: 0, y: 10 }],
    ["b", { x: 0, y: 0 }],
  ]);
  expect(layoutFrame(start, nodes, 0.5)[0].position).toEqual({ x: 20, y: 15 });
  expect(layoutFrame(start, nodes, 0.5)[1]).toBe(nodes[1]);
  expect(layoutFrame(start, nodes, 1)).toBe(nodes);
  expect(nodes[0].position.x).toBe(40);
});
