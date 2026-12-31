import type { NodeContext } from "@workflow/engine";
import {
  parseRows,
  sheetRows,
  sheetsNode,
  sheetsRange,
  validateNode,
} from "@workflow/node-definitions";
import { type HttpClient, implementNode } from "@workflow/sdk";
import { resolveValue } from "../../input";
export const integration = implementNode(
  sheetsNode,
  async ({ params, input, http }) => {
    const { operation, spreadsheetId, sheet, range } = params;
    const limits = sheetsRange(spreadsheetId, sheet, range);
    const rows =
      operation === "read"
        ? null
        : sheetRows(
            params.valueMode === "expression" ? input : parseRows(params.value),
            limits,
          );
    const result = await http.request({
      operation,
      spreadsheetId,
      sheet,
      range,
      rows,
    });
    return { out: result.body };
  },
);
export async function execute(ctx: NodeContext, client?: HttpClient) {
  validateNode(
    {
      id: ctx.nodeKey,
      kind: "googleSheets",
      config: ctx.config as Record<string, string>,
    },
    false,
  );
  return integration.run(
    {
      ...ctx,
      input:
        ctx.config.operation !== "read" && ctx.config.valueMode === "expression"
          ? resolveValue(ctx)
          : null,
    },
    ctx.config,
    client,
  );
}
