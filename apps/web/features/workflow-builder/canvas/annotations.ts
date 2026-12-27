import {
  type CanvasAnnotation,
  validGroupMembership,
} from "@workflow/contracts";
import type { Tile } from "../model/graph";
import { tileHeight, tileWidth } from "./alignment";

type Rect = { x: number; y: number; width: number; height: number };
export function annotationRects(items: CanvasAnnotation[], nodes: Tile[]) {
  const rects = new Map<string, Rect>();
  const groups = items
    .filter((a) => a.type === "group")
    .sort((a, b) => a.nodeIds.length - b.nodeIds.length);
  for (const item of items)
    if (item.type === "note")
      rects.set(item.id, {
        x: item.x,
        y: item.y,
        width: item.width,
        height: item.height,
      });
  for (const group of groups) {
    const boxes: Rect[] = nodes
      .filter((n) => group.nodeIds.includes(n.id))
      .map((n) => ({
        ...n.position,
        width: tileWidth(n),
        height: tileHeight(n),
      }));
    for (const child of groups) {
      if (child.nodeIds.length >= group.nodeIds.length) break;
      const box = rects.get(child.id);
      if (box && child.nodeIds.every((id) => group.nodeIds.includes(id)))
        boxes.push(box);
    }
    if (!boxes.length) continue;
    const x = Math.min(...boxes.map((r) => r.x)) - 24;
    const y = Math.min(...boxes.map((r) => r.y)) - 62;
    const right = Math.max(...boxes.map((r) => r.x + r.width)) + 24;
    const bottom = Math.max(...boxes.map((r) => r.y + r.height)) + 24;
    rects.set(group.id, {
      x,
      y,
      width: Math.max(254, right - x) + (group.extraWidth ?? 0),
      height: bottom - y + (group.extraHeight ?? 0),
    });
  }
  return rects;
}
export function annotationRect(item: CanvasAnnotation, nodes: Tile[]) {
  return annotationRects([item], nodes).get(item.id);
}

function canvasBoxes(nodes: Tile[], annotations: CanvasAnnotation[]) {
  const boxes = nodes.map((n) => ({
    ...n.position,
    width: tileWidth(n),
    height: tileHeight(n),
  }));
  boxes.push(...annotationRects(annotations, nodes).values());
  return boxes;
}

export const noteSize = { width: 264, height: 172 };

export function placeNote(
  center: Tile["position"],
  nodes: Tile[],
  items: CanvasAnnotation[],
) {
  const { width, height } = noteSize;
  const x = center.x - width / 2;
  const top = center.y - height / 2;
  const gap = 24;
  const blocked = canvasBoxes(nodes, items)
    .filter((b) => b.x < x + width + gap && b.x + b.width + gap > x)
    .map((b) => ({ start: b.y - gap - height, end: b.y + b.height + gap }));
  const candidates = [top, ...blocked.flatMap((b) => [b.start, b.end])];
  const y =
    candidates
      .sort((a, b) => Math.abs(a - top) - Math.abs(b - top))
      .find((y) => blocked.every((b) => y <= b.start || y >= b.end)) ?? top;
  return { x, y };
}

export function canvasBounds(nodes: Tile[], annotations: CanvasAnnotation[]) {
  const boxes = canvasBoxes(nodes, annotations);
  if (!boxes.length) return;
  const x = Math.min(...boxes.map((r) => r.x));
  const y = Math.min(...boxes.map((r) => r.y));
  return {
    x,
    y,
    width: Math.max(...boxes.map((r) => r.x + r.width)) - x,
    height: Math.max(...boxes.map((r) => r.y + r.height)) - y,
  };
}

export function canGroup(nodes: Tile[], items: CanvasAnnotation[]) {
  const ids = nodes.filter((n) => n.selected).map((n) => n.id);
  return (
    ids.length >= 2 &&
    items.length < 40 &&
    validGroupMembership([
      ...items.flatMap((a) => (a.type === "group" ? [a.nodeIds] : [])),
      ids,
    ])
  );
}
