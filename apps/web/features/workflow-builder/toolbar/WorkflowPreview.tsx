import type { WorkflowThumbnail } from "@workflow/contracts";
import { motion, useReducedMotion } from "motion/react";
import { Glyph } from "../nodes/NodeGlyph";

// Render only the topology and operation symbols. No node inputs or credentials.
export function WorkflowPreview({
  nodes,
  edges,
  symbolSize = 28,
}: Pick<WorkflowThumbnail, "nodes" | "edges"> & { symbolSize?: number }) {
  const reduceMotion = useReducedMotion();
  if (!nodes.length) return null;
  const xs = nodes.map((n) => n.x);
  const ys = nodes.map((n) => n.y);
  const x0 = Math.min(...xs);
  const y0 = Math.min(...ys);
  const width = Math.max(...xs) - x0;
  const height = Math.max(...ys) - y0;
  const maxSize = nodes.length > 12 ? 16 : symbolSize;
  const scaleX = Math.min(0.38, 354 / (width || 1));
  const scaleY = Math.min(0.38, (106 - maxSize) / (height || 1));
  const points = new Map(
    nodes.map((n) => [
      n.id,
      {
        x: 200 + (n.x - x0 - width / 2) * scaleX,
        y: 58 + (n.y - y0 - height / 2) * scaleY,
        kind: n.kind,
      },
    ]),
  );
  // Fit the symbols to the tightest spacing in tall branches and long chains.
  let size = maxSize;
  const positions = Array.from(points.values());
  for (const [i, a] of positions.entries()) {
    for (let j = 0; j < i; j++) {
      const b = positions[j];
      const gap = Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
      if (gap) size = Math.min(size, Math.max(4, gap - 2));
    }
  }
  return (
    <svg
      className="block w-full text-muted-foreground"
      aria-hidden="true"
      viewBox="0 0 400 116"
    >
      {edges.map(({ source, target, sourcePort, targetPort }) => {
        const a = points.get(source);
        const b = points.get(target);
        if (!a || !b) return null;
        const mid = (a.x + b.x) / 2;
        return (
          <motion.path
            initial={reduceMotion ? false : { pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{
              duration: 0.22,
              delay: 0.2 * (a.x / 400),
              ease: "easeOut",
            }}
            key={JSON.stringify([source, target, sourcePort, targetPort])}
            d={`M${a.x} ${a.y} C${mid} ${a.y} ${mid} ${b.y} ${b.x} ${b.y}`}
            fill="none"
            stroke="currentColor"
            opacity="0.65"
          />
        );
      })}
      {Array.from(points, ([id, { x, y, kind }]) => (
        <g key={id} transform={`translate(${x} ${y}) scale(${size / 32})`}>
          <rect
            x="-16"
            y="-16"
            width="32"
            height="32"
            rx="8"
            fill="var(--card)"
            stroke="var(--input)"
          />
          <g transform="translate(-10 -10) scale(.625)">
            <Glyph kind={kind} />
          </g>
        </g>
      ))}
    </svg>
  );
}
