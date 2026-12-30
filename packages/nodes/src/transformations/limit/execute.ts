import type { NodeExecutor } from "@workflow/engine";
import { limitItems, readCollection } from "@workflow/items";
import { checkJson, limitNode } from "@workflow/node-definitions";
import { implementNode } from "@workflow/sdk";
import { data } from "../../input";

export const integration = implementNode(limitNode, ({ input, params }) => {
  const out = limitItems(readCollection(input), params);
  checkJson(out);
  return { out };
});
export const execute: NodeExecutor = (ctx) =>
  integration.run({ ...ctx, input: data(ctx) }, ctx.config);
