import { graphIssues, type PlaygroundGraph } from "@workflow/contracts";

// Bypass a single transformation for one preview. Avoid branching, control,
// side-effecting and terminal nodes. Keep the order of each target's inputs.
export function bypassCandidate(
  graph: PlaygroundGraph,
  id: string,
): PlaygroundGraph | undefined {
  const node = graph.nodes.find((n) => n.id === id);
  if (
    !node ||
    ![
      "set",
      "math",
      "text",
      "dateTime",
      "filter",
      "sort",
      "limit",
      "aggregate",
      "flatten",
      "groupBy",
      "splitOut",
      "removeDuplicates",
    ].includes(node.kind)
  )
    return;
  const incoming = graph.edges.filter((e) => e.target === id);
  const outgoing = graph.edges.filter((e) => e.source === id);
  if (
    incoming.length !== 1 ||
    !outgoing.length ||
    outgoing.some((e) => e.sourcePort !== "out")
  )
    return;
  const { source, sourcePort } = incoming[0];
  const candidate = {
    nodes: graph.nodes.filter((n) => n.id !== id),
    edges: graph.edges
      .filter((e) => e.target !== id)
      .map((e) => (e.source === id ? { ...e, source, sourcePort } : e)),
  };
  return candidate;
}
export function withoutTransform(graph: PlaygroundGraph, id: string) {
  const candidate = bypassCandidate(graph, id);
  if (candidate && !graphIssues(candidate).length) return candidate;
}
