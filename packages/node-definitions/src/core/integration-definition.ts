import { type Definition, defaultsFor, parseParams } from "@workflow/sdk";
import type { PlaygroundKind } from "@workflow/types";
import type { NodeDefinition } from "./node-definition";
import type { NodeProperty } from "./node-property";
import { invalid } from "./validation";

// Project only UI fields, never a handler, injected client or credential declaration.
export function integrationDefinition<
  D extends Definition & { type: PlaygroundKind },
>(
  definition: D,
  presentation: Pick<NodeDefinition, "category" | "color" | "hint"> &
    Partial<Pick<NodeDefinition, "validate">>,
) {
  const { name, type, version, ports } = definition;
  const properties: NodeProperty[] = definition.properties.map((p) => ({
    key: p.key,
    label: p.label,
    ...(p.help && { help: p.help }),
    ...(p.when && { when: { key: p.when.key, values: [...p.when.values] } }),
    ...(p.type === "integer" && { control: "integer" as const }),
    ...(p.type === "select" && { options: { ...p.options } }),
    ...(p.type === "string" && p.multiline && { multiline: true }),
    ...(p.type === "string" && p.editor && { control: p.editor }),
    ...(p.type === "string" &&
      p.expressionMode && { expressionMode: p.expressionMode }),
  }));
  return {
    type,
    name,
    version,
    ports: [...ports],
    properties,
    category: presentation.category,
    hint: presentation.hint,
    color: presentation.color,
    defaults: defaultsFor(definition),
    validate(config: Record<string, string>) {
      presentation.validate?.(config);
      try {
        parseParams(definition, config);
      } catch (error) {
        invalid(
          error instanceof TypeError ? error.message : "Invalid settings.",
        );
      }
    },
  } satisfies NodeDefinition;
}
