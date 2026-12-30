import type { NodeExecutor } from "@workflow/engine";
import { splitOut } from "@workflow/items";
import { checkJson, object, splitOutNode } from "@workflow/node-definitions";
import { implementNode } from "@workflow/sdk";
import { data, resolveValue } from "../../input";

export const integration = implementNode(splitOutNode, ({ input, params }) => {
  const field = params.value;
  const out = splitOut(
    params.valueMode === "expression"
      ? input
      : object(input) && Object.hasOwn(input, field)
        ? input[field]
        : undefined,
  );
  checkJson(out);
  return { out };
});
export const execute: NodeExecutor = (ctx) =>
  integration.run(
    {
      ...ctx,
      input:
        ctx.config.valueMode === "expression" ? resolveValue(ctx) : data(ctx),
    },
    ctx.config,
  );
