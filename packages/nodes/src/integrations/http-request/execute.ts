import type { NodeContext } from "@workflow/engine";
import { hasRequestBody, validateNode } from "@workflow/node-definitions";
import { resolveValue } from "../../input";
import { createHttpClient, type HttpAccess } from "../http-client";

export async function execute(ctx: NodeContext, access?: HttpAccess) {
  const client = createHttpClient("httpRequest", ctx, access);
  validateNode(
    {
      id: ctx.nodeKey,
      kind: "httpRequest",
      config: ctx.config as Record<string, string>,
    },
    false,
  );

  const value = hasRequestBody(String(ctx.config.method))
    ? resolveValue(ctx)
    : undefined;
  return { out: await client.request(value) };
}
