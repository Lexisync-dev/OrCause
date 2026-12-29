import { templates } from "../../templates/catalog";

// Project the same built-ins as the workspace on the server. Keep draft
// configuration and builder dependencies out of the marketing client.
export function publicTemplates() {
  return templates.map(({ create, ...template }) => {
    const draft = create();
    return {
      ...template,
      nodes: draft.nodes.map(({ id, position, data }) => ({
        id,
        ...position,
        kind: data.kind,
        label: data.label,
      })),
      edges: draft.edges.map(({ id, source, target, sourceHandle }) => ({
        id,
        source,
        target,
        sourcePort: sourceHandle ?? "out",
      })),
    };
  });
}
export type Template = ReturnType<typeof publicTemplates>[number];
export function fulfillment() {
  const template = publicTemplates().find((t) => t.id === "fulfillment");
  if (!template) throw new Error("Missing fulfillment sample");
  return template;
}
