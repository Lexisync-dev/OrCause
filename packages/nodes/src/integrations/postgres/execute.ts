import type { Json, NodeContext } from "@workflow/engine";
import {
  type PostgresPlan,
  postgresNode,
  postgresPlan,
  validateNode,
} from "@workflow/node-definitions";
import { implementNode } from "@workflow/sdk";
import { resolveValue } from "../../input";

const integration = implementNode(
  postgresNode,
  async ({ database, input }) => ({ out: await database.execute(input) }),
);
export async function execute(
  ctx: NodeContext,
  send?: (plan: PostgresPlan) => Promise<Json>,
) {
  const config = ctx.config as Record<string, string>;
  validateNode({ id: ctx.nodeKey, kind: "postgres", config }, false);
  if (!send) throw Error("PostgreSQL requires an active worker.");
  return integration.run(
    { ...ctx, input: resolveValue(ctx) },
    config,
    undefined,
    {
      execute: (value) => send(postgresPlan(config, value)),
    },
  );
}
