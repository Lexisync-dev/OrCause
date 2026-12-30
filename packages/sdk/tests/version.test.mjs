import { expect, test } from "bun:test";
import { createRegistry, defineNode, implementNode } from "../src";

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

test("one registry dispatches old and new executors with their own parameter schemas", () => {
  const base = { name: "Demo", type: "example.counter", ports: ["out"] };
  const first = implementNode(
    defineNode({ ...base, version: 1, properties: [] }),
    () => ({ out: 1 }),
  );
  const next = implementNode(
    defineNode({
      ...base,
      version: 2,
      properties: [
        { key: "amount", type: "integer", label: "Amount", default: "2" },
      ],
    }),
    (ctx) => ({ out: ctx.params.amount }),
  );
  const registry = createRegistry([next, first]);
  const dispatch = (config) =>
    registry.resolve(base.type, config).run({}, config);
  expect(dispatch({})).toEqual({ out: 1 });
  expect(dispatch({ definitionVersion: "1" })).toEqual({ out: 1 });
  expect(dispatch({ definitionVersion: "2", amount: "9" })).toEqual({ out: 9 });
  expect(() => dispatch({ definitionVersion: "3" })).toThrow();
});
