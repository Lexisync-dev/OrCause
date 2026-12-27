import { graphIssues, type PlaygroundKind } from "@workflow/contracts";
import {
  definitions,
  inputPorts,
  isTrigger,
  ports,
} from "@workflow/node-definitions";
import { type Draft, serialize, tile } from "../model/graph";

export function planReplacement(
  draft: Draft,
  id: string,
  kind: PlaygroundKind,
) {
  const previous = draft.nodes.find((n) => n.id === id);
  if (
    !previous ||
    kind === previous.data.kind ||
    isTrigger(kind) !== isTrigger(previous.data.kind)
  )
    return;
  const { position, data } = previous;
  const label =
    data.label === definitions[data.kind].name
      ? definitions[kind].name
      : data.label;
  const next = tile(kind, id, position.x, position.y, label);
  const nodes = draft.nodes.map((n) => (n.id === id ? next : n));
  const inputs = inputPorts(kind);
  const outputs = ports(kind);
  const occupied = new Set<string>();
  // Preserve original order, including a merge's first input when narrowing to one.
  const edges = draft.edges.filter((edge) => {
    if (edge.source === id) return outputs.includes(edge.sourceHandle ?? "out");
    if (edge.target !== id) return true;
    const port = inputs.find((p) => p.id === (edge.targetHandle ?? "in"));
    if (!port || (!port.multiple && occupied.has(port.id))) return false;
    occupied.add(port.id);
    return true;
  });
  if (graphIssues(serialize({ ...draft, nodes, edges }), true).length) return;
  return { nodes, edges, removed: draft.edges.length - edges.length };
}
