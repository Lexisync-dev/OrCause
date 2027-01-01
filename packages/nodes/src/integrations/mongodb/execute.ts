import type { Json, NodeContext } from "@workflow/engine";
import {
  mongodbNode,
  mongodbPlan,
  validateNode,
} from "@workflow/node-definitions";
import { implementNode } from "@workflow/sdk";
import { resolveValue } from "../../input";

const integration = implementNode(mongodbNode, async ({ database, input }) => ({
  out: await database.execute(input),
}));
export async function execute(
  ctx: NodeContext,
  send?: (plan: ReturnType<typeof mongodbPlan>) => Promise<Json>,
) {
  const config = ctx.config as Record<string, string>;
  validateNode({ id: ctx.nodeKey, kind: "mongodb", config }, false);
  if (!send) throw Error("MongoDB requires an active worker.");
  return integration.run(
    { ...ctx, input: resolveValue(ctx) },
    config,
    undefined,
    {
      execute: (value) => send(mongodbPlan(config, value)),
    },
  );
}
