import type { Json, NodeContext } from "@workflow/engine";
import { mysqlNode, mysqlPlan, validateNode } from "@workflow/node-definitions";
import { implementNode } from "@workflow/sdk";
import { resolveValue } from "../../input";

const integration = implementNode(mysqlNode, async ({ database, input }) => ({
  out: await database.execute(input),
}));
export async function execute(
  ctx: NodeContext,
  send?: (plan: ReturnType<typeof mysqlPlan>) => Promise<Json>,
) {
  const config = ctx.config as Record<string, string>;
  validateNode({ id: ctx.nodeKey, kind: "mysql", config }, false);
  if (!send) throw Error("MySQL requires an active worker.");
  return integration.run(
    { ...ctx, input: resolveValue(ctx) },
    config,
    undefined,
    {
      execute: (value) => send(mysqlPlan(config, value)),
    },
  );
}
