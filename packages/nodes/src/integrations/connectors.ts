import type { Json, NodeContext } from "@workflow/engine";
import {
  type ConnectorKind,
  connectorArgs,
  connectorKinds,
  connectorNodes,
  validateNode,
} from "@workflow/node-definitions";
import { implementNode } from "@workflow/sdk";
import type { JsonObject } from "@workflow/types";
import { resolveValue } from "../input";

function executor(kind: ConnectorKind) {
  const handler = implementNode(
    connectorNodes[kind].node,
    async ({ connector, input }) => ({ out: await connector.execute(input) }),
  );
  return async (
    ctx: NodeContext,
    send?: (op: string, args: JsonObject) => Promise<Json>,
  ) => {
    const config = ctx.config as Record<string, string>;
    validateNode({ id: ctx.nodeKey, kind, config }, false);
    if (!send) throw Error("Connector requires an active worker.");
    return handler.run(
      { ...ctx, input: resolveValue(ctx) },
      config,
      undefined,
      {
        execute: (value) =>
          send(config.operation, connectorArgs(kind, config.operation, value)),
      },
    );
  };
}
export const connectorHandlers = Object.fromEntries(
  connectorKinds.map((kind) => [kind, executor(kind)]),
) as Record<ConnectorKind, ReturnType<typeof executor>>;
export const connectorBindings = Object.fromEntries(
  connectorKinds.map((kind) => [kind, [connectorHandlers[kind]]]),
) as Record<ConnectorKind, [ReturnType<typeof executor>]>;
