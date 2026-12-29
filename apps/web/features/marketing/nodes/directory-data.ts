import { definitions } from "@workflow/node-definitions";
import { catalog } from "../../workflow-builder/nodes/node-catalog";
import { descriptions } from "../../workflow-builder/nodes/node-descriptions";
import { publicTemplates } from "../templates/public-templates";

export function directory() {
  const templates = publicTemplates();
  return catalog.flatMap(({ title, kinds }) =>
    kinds.map((kind) => ({
      kind,
      category: title,
      name: definitions[kind].name,
      description: descriptions[kind],
      hint: definitions[kind].hint,
      fields: definitions[kind].properties.map(({ label }) => label),
      related: templates
        .filter((t) => t.nodes.some((n) => n.kind === kind))
        .map(({ id, name }) => ({ id, name })),
    })),
  );
}
export type Entry = ReturnType<typeof directory>[number];
