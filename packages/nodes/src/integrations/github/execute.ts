import type { NodeContext } from "@workflow/engine";
import {
  githubNode,
  validateGitHubBody,
  validateNode,
} from "@workflow/node-definitions";
import { type HttpClient, implementNode } from "@workflow/sdk";
import { resolveValue } from "../../input";
export const integration = implementNode(
  githubNode,
  async ({ params, http, input }) => {
    const value = params.valueMode === "expression" ? input : params.value;
    validateGitHubBody(params.operation, value);
    const result = await http.request({ ...params, value });
    return { out: result.body };
  },
);
export async function execute(ctx: NodeContext, client?: HttpClient) {
  validateNode(
    {
      id: ctx.nodeKey,
      kind: "github",
      config: ctx.config as Record<string, string>,
    },
    false,
  );
  const writes = ["createIssue", "commentIssue"].includes(
    String(ctx.config.operation),
  );
  return integration.run(
    {
      ...ctx,
      input:
        writes && ctx.config.valueMode === "expression"
          ? resolveValue(ctx)
          : null,
    },
    ctx.config,
    client,
  );
}
