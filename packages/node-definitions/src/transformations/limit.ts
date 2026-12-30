import { type LimitOptions, maxItems } from "@workflow/items";
import { defineNode } from "@workflow/sdk";
import { integrationDefinition } from "../core/integration-definition";
import { invalid } from "../core/validation";

export function limitOptions({
  position,
  count,
}: Record<string, unknown>): LimitOptions {
  if (position !== "first" && position !== "last")
    invalid("Choose first or last items.");
  if (
    typeof count !== "string" ||
    !/^\d+$/.test(count) ||
    Number(count) > maxItems
  )
    invalid(`Enter a whole number from 0 to ${maxItems}.`);
  return { position, count: Number(count) };
}

export const limitNode = defineNode({
  type: "limit",
  name: "Limit",
  version: 1,
  ports: ["out"],
  properties: [
    {
      key: "position",
      type: "select",
      default: "first",
      label: "Keep",
      options: { first: "First items", last: "Last items" },
    },
    { key: "count", type: "integer", default: "1", label: "Maximum items" },
  ],
});
export const limitDefinition = integrationDefinition(limitNode, {
  category: "transformations",
  color: "#8054ac",
  hint: `Keep up to ${maxItems} items in their current order. Use Sort first to keep the highest or lowest values. Zero returns an empty collection.`,
  validate(config) {
    limitOptions(config);
  },
});
