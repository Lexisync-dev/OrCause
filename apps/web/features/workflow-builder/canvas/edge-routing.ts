import type { Tile } from "../model/graph";
import { tileHeight, tileWidth } from "./alignment";

type Endpoint = {
  sourceX: number;
  sourceY: number;
  targetX: number;
  targetY: number;
};
export function routingBoxes(nodes: Tile[]) {
  return nodes.map((n) => ({
    id: n.id,
    left: n.position.x - 12,
    right: n.position.x + tileWidth(n) + 12,
    top: n.position.y - 18,
    bottom: n.position.y + tileHeight(n) + 18,
  }));
}

// For forward runs, try a clear horizontal lane with two vertical legs.
// Keep the default spline when there is no safe detour.
export function detour(
  { sourceX: x, sourceY: y, targetX: r, targetY: b }: Endpoint,
  boxes: ReturnType<typeof routingBoxes>,
  source: string,
  target: string,
): [string, number, number] | undefined {
  const a = x + 22,
    z = r - 22;
  if (z - a < 36) return;
  const obstacles = boxes.filter(
    (o) => o.id !== source && o.id !== target && o.right > a && o.left < z,
  );
  if (!obstacles.length) return;
  if (
    !obstacles.some((o) => {
      const mid = Math.max(a, Math.min(z, (o.left + o.right) / 2));
      const t = (mid - a) / (z - a);
      const line = y + (b - y) * t;
      return o.top < line && o.bottom > line;
    })
  )
    return;
  const lanes = Array.from(
    new Set(obstacles.flatMap((o) => [o.top - 8, o.bottom + 8])),
  );
  const cost = (h: number) => Math.abs(y - h) + Math.abs(b - h);
  const lane = lanes
    .sort((l, h) => cost(l) - cost(h))
    .find(
      (h) =>
        !obstacles.some(
          (o) =>
            (o.top < h && o.bottom > h) ||
            (o.left < a &&
              o.top < Math.max(y, h) &&
              o.bottom > Math.min(y, h)) ||
            (o.right > z &&
              o.top < Math.max(b, h) &&
              o.bottom > Math.min(b, h)),
        ),
    );
  if (lane === undefined) return;
  const d = Math.min(8, Math.abs(y - lane) / 2, Math.abs(b - lane) / 2);
  const s = Math.sign(lane - y) * d,
    t = Math.sign(b - lane) * d;
  return [
    `M${x},${y} H${a - d} Q${a},${y} ${a},${y + s} V${lane - s} Q${a},${lane} ${a + d},${lane} H${z - d} Q${z},${lane} ${z},${lane + t} V${b - t} Q${z},${b} ${z + d},${b} H${r}`,
    (x + r) / 2,
    lane,
  ];
}

export function outputSummary(value: unknown) {
  if (value === undefined) return;
  if (value === null) return "null";
  if (Array.isArray(value)) return `Array (${value.length})`;
  if (typeof value === "object") {
    const count = Object.keys(value).length;
    return `${count} field${count === 1 ? "" : "s"}`;
  }
  return typeof value;
}
