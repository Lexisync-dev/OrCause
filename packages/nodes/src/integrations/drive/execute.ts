import type { NodeContext } from "@workflow/engine";
import { driveNode, validateNode } from "@workflow/node-definitions";
import { type HttpClient, implementNode } from "@workflow/sdk";
import { resolveValue } from "../../input";
export const integration = implementNode(
  driveNode,
  async ({ params, input, http }) => {
    const { operation, fileId, name } = params;
    const result = await http.request({
      operation,
      fileId: fileId ?? "",
      name: name ?? "",
      value:
        operation === "upload"
          ? params.valueMode === "expression"
            ? input
            : params.value
          : null,
    });
    return { out: result.body };
  },
);
export async function execute(ctx: NodeContext, client?: HttpClient) {
  validateNode(
    {
      id: ctx.nodeKey,
      kind: "googleDrive",
      config: ctx.config as Record<string, string>,
    },
    false,
  );
  return integration.run(
    {
      ...ctx,
      input:
        ctx.config.operation === "upload" &&
        ctx.config.valueMode === "expression"
          ? resolveValue(ctx)
          : null,
    },
    ctx.config,
    client,
  );
}
