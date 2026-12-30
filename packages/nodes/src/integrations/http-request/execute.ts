import type { NodeContext } from "@workflow/engine";
import {
  hasRequestBody,
  httpRequestNode,
  validateNode,
} from "@workflow/node-definitions";
import { implementNode } from "@workflow/sdk";
import { resolveValue } from "../../input";
import { createHttpClient, type HttpAccess } from "../http-client";

export const integration = implementNode(
  httpRequestNode,
  async ({ http, params, input }) => ({
    out: await http.request(hasRequestBody(params.method) ? input : undefined),
  }),
);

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
    : null;
  return integration.run({ ...ctx, input: value }, ctx.config, client);
}
