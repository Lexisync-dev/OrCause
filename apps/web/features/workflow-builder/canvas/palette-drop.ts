import type { PlaygroundKind } from "@workflow/contracts";
import { isTrigger, ports } from "@workflow/node-definitions";
import { type NodeGroup, type Tile, tile } from "../model/graph";
import { nodeDesign } from "../nodes/node-design";
import { overlapsTile, rowStep, snapNodes } from "./alignment";
export type Point = Tile["position"];

export function centeredPosition(point: Point, kind?: PlaygroundKind) {
  const frame = nodeDesign(kind);
  return { x: point.x - frame.width / 2, y: point.y - frame.faceHeight / 2 };
}

export function planDrop(
  graph: NodeGroup,
  kind: PlaygroundKind,
  edgeId?: string,
) {
  if (graph.nodes.length >= 40)
    return { type: "blocked", message: "40 node limit reached" } as const;
  if (!edgeId) {
    if (isTrigger(kind) && graph.nodes.some((n) => isTrigger(n.data.kind)))
      return {
        type: "blocked",
        message: "A trigger already exists",
      } as const;
    return { type: "canvas" } as const;
  }
  if (isTrigger(kind) || !ports(kind).length)
    return {
      type: "blocked",
      message: "This node cannot go between two nodes",
    } as const;
  if (graph.edges.length >= 80)
    return { type: "blocked", message: "80 connection limit reached" } as const;
  if (!graph.edges.some((e) => e.id === edgeId))
    return { type: "blocked", message: "Connection no longer exists" } as const;
  const outputs = ports(kind);
  return outputs.length > 1
    ? ({ type: "choose", edgeId } as const)
    : ({ type: "insert", edgeId, port: outputs[0] } as const);
}

export function availablePosition(
  nodes: Tile[],
  { x, y }: Point,
  kind?: PlaygroundKind,
) {
  const { width, height } = nodeDesign(kind);
  while (nodes.some((n) => overlapsTile(n, x, y, height, width))) y += rowStep;
  return { x, y };
}

export function palettePlacement(
  nodes: Tile[],
  kind: PlaygroundKind,
  point: Point,
  zoom: number,
) {
  const { x, y } = centeredPosition(point, kind);
  const { offset, guides } = snapNodes(
    [tile(kind, "preview", x, y)],
    nodes,
    zoom,
  );
  const snapped = { x: x + offset.x, y: y + offset.y };
  const position = availablePosition(nodes, snapped, kind);
  // The collision fallback moves the tile down, away from its target row.
  return {
    position,
    guides:
      position.y === snapped.y ? guides : guides.filter((g) => g.axis === "x"),
  };
}
