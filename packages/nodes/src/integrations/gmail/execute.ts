import type { NodeContext } from "@workflow/engine";
import { gmailNode, gmailText, validateNode } from "@workflow/node-definitions";
import { type HttpClient, implementNode } from "@workflow/sdk";
import { resolveValue } from "../../input";
export const integration = implementNode(
  gmailNode,
  async ({ http, params, input }) => {
    const text = params.valueMode === "expression" ? input : params.value;
    gmailText(text);
    const result = await http.request({
      to: params.to,
      subject: params.subject,
      text,
    });
    return { out: result.body };
  },
);
export async function execute(ctx: NodeContext, client?: HttpClient) {
  validateNode(
    {
      id: ctx.nodeKey,
      kind: "gmailSend",
      config: ctx.config as Record<string, string>,
    },
    false,
  );
  return integration.run(
    {
      ...ctx,
      input: ctx.config.valueMode === "expression" ? resolveValue(ctx) : null,
    },
    ctx.config,
    client,
  );
}
