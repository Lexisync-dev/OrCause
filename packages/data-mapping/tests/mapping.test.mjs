import { expect, test } from "bun:test";
import {
  evaluateMapping,
  inferFields,
  matchField,
  readMapping,
  remapSources,
} from "../src";

const row = (target, source, transform = "copy", fallback) => ({
  source,
  target,
  transform,
  fallback,
});
const plan = (rows, each) => JSON.stringify({ version: 1, rows, each });
const ctx = {
  json: { name: "  AL ", qty: "2", items: [{ price: 0 }, { price: null }, {}] },
  execution: { id: "run" },
  node: (id) => (id === "a" ? { active: false } : undefined),
};
test("discover nested and indexed fields, respecting unsafe keys, depth and ambiguous names", () => {
  const data = {
    ...ctx.json,
    child: { "full name": "Ada", name: "nested" },
    constructor: 1,
  };
  Object.defineProperty(data, "hidden", {
    enumerable: true,
    get() {
      throw Error("getter");
    },
  });
  const fields = inferFields(data);
  expect(fields.find((f) => f.path === "$json.items[0].price")?.type).toBe(
    "number",
  );
  expect(fields.some((f) => f.key === "constructor")).toBe(false);
  expect(matchField(fields, "full_name", "string").path).toBe(
    '$json.child["full name"]',
  );
  expect(matchField(fields, "name")).toBeUndefined();
  expect(matchField(fields, "qty", "number")).toBeUndefined();
  expect(inferFields(data, "$json", 2)).toHaveLength(2);
});
test("map an object with typed transformations and no sample leakage", () => {
  const source = plan([
    row("customer.name", "$json.name", "trim"),
    row("count", "$json.qty", "number"),
    row("active", "$node['a'].json.active", "copy", "true"),
  ]);
  expect(evaluateMapping(source, ctx, ["a"])).toEqual({
    customer: { name: "AL" },
    count: 2,
    active: false,
  });
  expect(() => readMapping(source, [])).toThrow("upstream");
  expect(remapSources(source, new Map([["a", "b"]]))).toContain("$node['b']");
});
test("map each item with null and missing fallbacks without replacing zero", () => {
  const source = plan(
    [row("cost", "$json.price", "number", "99")],
    "$json.items",
  );
  expect(evaluateMapping(source, ctx)).toEqual([
    { cost: 0 },
    { cost: 99 },
    { cost: 99 },
  ]);
  expect(() =>
    evaluateMapping(source, { ...ctx, json: { items: [{ price: "free" }] } }),
  ).toThrow("Item 1");
  expect(() =>
    evaluateMapping(source, { ...ctx, json: { items: Array(501).fill({}) } }),
  ).toThrow("500");
});
test("only valid paths, nonoverlapping keys and scalar defaults are accepted", () => {
  for (const rows of [
    [row("a", "$json"), row("a.b", "$json")],
    [row("__proto__.x", "$json")],
    [row("a", "$json.name }}{{ $json")],
    [row("a", "$json", "copy", "{}")],
    [row("a", "$json", "bad")],
    Array(33).fill(row("a", "$json")),
  ])
    expect(() => readMapping(plan(rows))).toThrow();
  expect(() =>
    evaluateMapping(plan([row("a", "$json.name", "number")]), ctx),
  ).toThrow("convert");
});
