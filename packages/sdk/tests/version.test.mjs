import { expect, test } from "bun:test";
import { createRegistry } from "../src";

test("stored pins select exact definitions even after newer versions are registered", () => {
  const first = { type: "app.sort", name: "Sort", version: 1 };
  const second = { ...first, version: 2 };
  const registry = createRegistry([second, first]);
  expect(registry.list()).toEqual([second]);
  expect(registry.latest(first.type)).toBe(second);
  expect(registry.resolve(first.type, {})).toBe(first);
  expect(
    registry.resolve(
      first.type,
      JSON.parse(JSON.stringify({ definitionVersion: "2" })),
    ),
  ).toBe(second);
  for (const pin of [
    "0",
    "01",
    "1.0",
    "3",
    null,
    undefined,
    1,
    "9007199254740993",
  ])
    expect(() =>
      registry.resolve(first.type, { definitionVersion: pin }),
    ).toThrow();
  expect(() => createRegistry([second]).resolve(first.type, {})).toThrow();
});
