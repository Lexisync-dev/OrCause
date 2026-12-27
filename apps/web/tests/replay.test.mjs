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
