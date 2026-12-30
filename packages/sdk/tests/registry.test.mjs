import { expect, test } from "bun:test";
import { bindExecutors, createRegistry, indexDefinitions } from "../src";

const item = { type: "demo", name: "Demo", version: 1 };
test("registration validates keys, duplicates and complete handler coverage", () => {
  expect(() => indexDefinitions({ wrong: item })).toThrow();
  expect(() => createRegistry([item, item])).toThrow();
  expect(() => bindExecutors({ demo: item }, {})).toThrow();
  const execute = () => ({ out: true });
  const bound = bindExecutors({ demo: item }, { demo: [execute, "retry"] });
  expect(bound.handlers.demo).toBe(execute);
  expect(bound.previewHandlers.demo).toBeUndefined();
  expect(bound.retryableKinds.has("demo")).toBe(true);
  expect(bound.replayableKinds).toEqual([]);
});
