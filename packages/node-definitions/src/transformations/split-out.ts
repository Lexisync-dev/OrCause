import { defineNode } from "@workflow/sdk";
import { integrationDefinition } from "../core/integration-definition";
import { invalid, isExpression } from "../core/validation";

export const splitOutNode = defineNode({
  type: "splitOut",
  name: "Split Out",
  version: 1,
  ports: ["out"],
  properties: [
    {
      key: "valueMode",
      type: "select",
      default: "fixed",
      label: "Array source",
      options: { fixed: "Field name", expression: "Expression" },
    },
    {
      key: "value",
      type: "string",
      default: "items",
      expressionMode: "valueMode",
      label: "Array field or expression",
    },
  ],
});
export const splitOutDefinition = integrationDefinition(splitOutNode, {
  category: "transformations",
  color: "#167c89",
  hint: "Choose a top-level array or use an expression for nested data. The next node receives one collection with count and items. Each item has index and json.",
  validate(config) {
    if (
      !isExpression(config) &&
      (!config.value.trim() || config.value.length > 80)
    )
      invalid("Enter an array field name of up to 80 characters.");
  },
});
