import { expect, test } from "bun:test";
import {
  definitions,
  isExpression,
  validateNode,
} from "@workflow/node-definitions";
import { execute as respond } from "./outputs/respond-to-webhook/execute";
import { execute as set } from "./transformations/set/execute";

const mapping = {
  valueMode: "mapping",
  value: JSON.stringify({
    version: 1,
    rows: [
      {
        target: "meta.id",
        source: '$node["trigger"].json.id',
        transform: "copy",
      },
      { target: "name", source: "$json.name", transform: "trim" },
    ],
  }),
};
const ctx = {
  inputs: [{ value: { name: " Test " } }],
  getNodeOutput: (id) => (id === "trigger" ? { out: { id: 23 } } : undefined),
};
test("set and response bodies evaluate the same typed mapping", () => {
  const value = { meta: { id: 23 }, name: "Test" };
  expect(
    set({ ...ctx, config: { ...mapping, field: "item" } }).out.item,
  ).toEqual(value);
  expect(
    respond({
      ...ctx,
      config: { ...definitions.respondToWebhook.defaults, ...mapping },
    }).out.body,
  ).toEqual(value);
});
test("mappings are restricted to supported nodes, methods and ancestors", () => {
  const validate = (kind, extra = {}) =>
    validateNode(
      {
        id: "a",
        kind,
        config: { ...definitions[kind].defaults, ...mapping, ...extra },
      },
      false,
    );
  validate("set");
  validate("httpRequest", { method: "POST", url: "https://example.com/" });
  expect(() => validate("httpRequest")).toThrow();
  expect(() => validate("math")).toThrow();
  expect(() => isExpression(mapping, [])).toThrow();
  expect(isExpression(mapping, ["trigger"])).toBe(true);
});
