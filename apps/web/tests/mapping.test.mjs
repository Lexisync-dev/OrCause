import { expect, test } from "bun:test";
import {
  discover,
  previewMapping,
  suggestRows,
  targetFields,
} from "../features/workflow-builder/inspector/mapping-preview";

test("infer each item and match nested destinations by key and type", () => {
  const data = {
    source: JSON.stringify({
      orders: [
        { item_name: "pen", price: 8 },
        { item_name: "ink", price: 4 },
      ],
    }),
  };
  const { fields, arrays } = discover("set", data, "$json.orders", []);
  expect(arrays).toEqual(["$json.orders"]);
  const targets = targetFields({
    value: '{"order":{"itemName":"","price":"n/a"}}',
  });
  const rows = suggestRows(fields, targets);
  expect(rows).toEqual([
    { source: "$json.item_name", target: "order.itemName", transform: "copy" },
  ]);
  const result = previewMapping(
    JSON.stringify({ version: 1, each: arrays[0], rows }),
    "set",
    data,
    [],
  );
  expect(JSON.parse(result.text)).toEqual([
    { order: { itemName: "pen" } },
    { order: { itemName: "ink" } },
  ]);
});
test("historical mappings use allowed node outputs and reject disconnected paths", () => {
  const data = {
    source: {
      label: "History",
      inputs: new Map(),
      outputs: new Map([["first", { count: 0 }]]),
    },
  };
  const { fields } = discover("set", data, "", ["first"]);
  const plan = JSON.stringify({ version: 1, rows: suggestRows(fields, []) });
  expect(previewMapping(plan, "set", data, []).invalid).toBe(true);
  expect(JSON.parse(previewMapping(plan, "set", data, ["first"]).text)).toEqual(
    { count: 0 },
  );
});

test("array discovery unions optional and mixed fields without unsafe auto-matches", () => {
  const data = {
    source: JSON.stringify({
      rows: [
        { id: 1, key: "first" },
        { id: 2, key: 0, extra: true },
      ],
    }),
  };
  const { fields } = discover("set", data, "$json.rows", []);
  expect(fields.find((f) => f.key === "key").types).toEqual([
    "string",
    "number",
  ]);
  expect(fields.find((f) => f.key === "extra").missing).toBe(1);
  expect(suggestRows(fields, []).map((r) => r.target)).toEqual(["id"]);
});
test("sampling windows and upstream field budgets are independent", () => {
  const rows = Array.from({ length: 26 }, (_, i) =>
    i === 25 ? { late: true } : { early: true },
  );
  const large = Object.fromEntries(
    Array.from({ length: 320 }, (_, i) => [`k${i}`, i]),
  );
  const data = {
    source: {
      label: "Test",
      inputs: new Map([["set", { rows }]]),
      outputs: new Map([
        ["large", large],
        ["last", { tail: 1 }],
      ]),
    },
  };
  const { fields, count } = discover(
    "set",
    data,
    "$json.rows",
    ["large", "last"],
    25,
  );
  expect(count).toBe(26);
  expect(fields.some((f) => f.key === "late")).toBe(true);
  expect(fields.some((f) => f.key === "early")).toBe(false);
  expect(fields.some((f) => f.key === "tail")).toBe(true);
});
