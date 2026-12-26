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
