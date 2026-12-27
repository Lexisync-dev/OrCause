import { evaluateMapping } from "@workflow/data-mapping";
import type { NodeContext } from "@workflow/engine";
import { evaluateExpression } from "@workflow/expressions";
import { object, parse } from "@workflow/node-definitions";
export function data({ inputs }: NodeContext) {
  const item = inputs[0]?.value;
  if (!object(item)) throw new TypeError();
  return item;
}

export function resolveValue(ctx: NodeContext) {
  const source = String(ctx.config.value);
  const mode = ctx.config.valueMode;
  if (mode !== "expression" && mode !== "mapping") return parse(source);
  const resolve = mode === "mapping" ? evaluateMapping : evaluateExpression;
  return resolve(source, {
    json: data(ctx),
    execution: { id: ctx.runId },
    node(id) {
      const outputs = ctx.getNodeOutput?.(id);
      if (!outputs) return;
      const values = Object.values(outputs);
      return values.length === 1 ? values[0] : undefined;
    },
  });
}
