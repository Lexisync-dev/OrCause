import { connectionIssue, type PlaygroundKind } from "@workflow/contracts";
import {
  definitions,
  inputPorts,
  isTrigger,
  outputPorts,
} from "@workflow/node-definitions";
import type { Connection } from "@xyflow/react";
import { type Draft, serialize, tile, wire } from "../model/graph";
import {
  availablePosition,
  centeredPosition,
  type Point,
} from "./palette-drop";

export type OpenEnd = {
  nodeId: string;
  side: "source" | "target";
  port: string;
};
export type ConnectionChoice = {
  kind: PlaygroundKind;
  port: string;
  label: string;
};

export function compatibleNodes(
  draft: Draft,
  end: OpenEnd,
): ConnectionChoice[] {
  const from = draft.nodes.find((n) => n.id === end.nodeId);
  if (!from || draft.nodes.length >= 40 || draft.edges.length >= 80) return [];
  const forward = end.side === "source";
  if (forward) {
    if (
      !outputPorts(from.data.kind, from.data.config).some(
        (p) => p.id === end.port,
      )
    )
      return [];
  } else {
    const input = inputPorts(from.data.kind).find((p) => p.id === end.port);
    if (
      !input ||
      (!input.multiple &&
        draft.edges.some(
          (e) =>
            e.target === end.nodeId && (e.targetHandle ?? "in") === end.port,
        ))
    )
      return [];
  }
  const hasTrigger = draft.nodes.some((n) => isTrigger(n.data.kind));
  return Object.values(definitions)
    .flatMap(({ type: kind, name }) => {
      if (hasTrigger && isTrigger(kind)) return [];
      const ports = forward
        ? inputPorts(kind)
        : outputPorts(kind, definitions[kind].defaults);
      return ports.map(({ id: port, label }) => ({
        kind,
        port,
        label: ports.length > 1 ? `${name} · ${label}` : name,
      }));
    })
    .sort((a, b) => a.label.localeCompare(b.label));
}

export function extendConnection(
  draft: Draft,
  end: OpenEnd,
  choice: ConnectionChoice,
  point: Point,
  id: string,
) {
  const { kind, port } = choice;
  if (
    !compatibleNodes(draft, end).some((o) => o.kind === kind && o.port === port)
  )
    return;
  const { x, y } = availablePosition(
    draft.nodes,
    centeredPosition(point, kind),
    kind,
  );
  const nodes = [...draft.nodes, tile(kind, id, x, y)];
  const edge =
    end.side === "source"
      ? wire(end.nodeId, id, end.port, port)
      : wire(id, end.nodeId, port, end.port);
  if (
    connectionIssue(serialize({ ...draft, nodes }), {
      source: edge.source,
      target: edge.target,
      sourcePort: edge.sourceHandle ?? "out",
      targetPort: edge.targetHandle ?? "in",
    })
  )
    return;
  return { nodes, edges: [...draft.edges, edge] };
}

// Replace in place so ordered fan-in keeps its original precedence.
export function reconnect(draft: Draft, id: string, connection: Connection) {
  const index = draft.edges.findIndex((e) => e.id === id);
  if (index < 0) return;
  const { source, target, sourceHandle, targetHandle } = connection;
  const sourcePort = sourceHandle ?? "out",
    targetPort = targetHandle ?? "in";
  const next = wire(source, target, sourcePort, targetPort);
  if (next.id === id) return;
  const graph = serialize(draft);
  graph.edges.splice(index, 1);
  if (connectionIssue(graph, { source, target, sourcePort, targetPort }))
    return;
  const edges = draft.edges.slice();
  edges[index] = { ...next, selected: draft.edges[index].selected };
  return edges;
}

export function compatibleEndpoints(
  draft: Draft,
  end: OpenEnd,
  replaceId?: string,
) {
  const graph = serialize(draft);
  if (replaceId) {
    const index = draft.edges.findIndex((e) => e.id === replaceId);
    if (index < 0) return [];
    graph.edges.splice(index, 1);
  }
  const forward = end.side === "source";
  return draft.nodes.flatMap(({ id, data }) => {
    if (id === end.nodeId) return [];
    const ports = forward
      ? inputPorts(data.kind)
      : outputPorts(data.kind, data.config);
    return ports.flatMap(({ id: port, label }) => {
      const edge = forward
        ? wire(end.nodeId, id, end.port, port)
        : wire(id, end.nodeId, port, end.port);
      if (
        connectionIssue(graph, {
          source: edge.source,
          target: edge.target,
          sourcePort: edge.sourceHandle ?? "out",
          targetPort: edge.targetHandle ?? "in",
        })
      )
        return [];
      return [
        {
          id,
          kind: data.kind,
          port,
          label: `${data.label || definitions[data.kind].name} · ${label}`,
          edge,
        },
      ];
    });
  });
}
