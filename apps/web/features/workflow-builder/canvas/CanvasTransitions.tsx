import { motionTiming } from "@workflow/ui";
import { ViewportPortal } from "@xyflow/react";
import { animate, motion, useReducedMotion } from "motion/react";
import { useLayoutEffect, useRef, useState } from "react";
import type { Tile } from "../model/graph";
import { Glyph } from "../nodes/NodeGlyph";
import { captionHeight, faceSize, nodeDesign } from "../nodes/node-design";
import { tileHeight, tileWidth } from "./alignment";

export function layoutFrame(
  from: Map<string, Tile["position"]>,
  nodes: Tile[],
  progress: number,
) {
  if (progress >= 1) return nodes;
  return nodes.map((node) => {
    const a = from.get(node.id);
    if (
      !a ||
      node.dragging ||
      (a.x === node.position.x && a.y === node.position.y)
    )
      return node;
    const b = node.position;
    return {
      ...node,
      position: {
        x: a.x + (b.x - a.x) * progress,
        y: a.y + (b.y - a.y) * progress,
      },
    };
  });
}

export function useLayoutTransition(
  nodes: Tile[],
  start?: Tile[],
  finish?: () => void,
) {
  const reduced = useReducedMotion();
  const [frame, setFrame] = useState<{
    from: Map<string, Tile["position"]>;
    progress: number;
  }>();
  useLayoutEffect(() => {
    if (!start) return;
    if (reduced) {
      finish?.();
      return;
    }
    const from = new Map(start.map((node) => [node.id, node.position]));
    setFrame({ from, progress: 0 });
    const done = () => {
      setFrame(undefined);
      finish?.();
    };
    const transition = animate(0, 1, {
      duration: motionTiming.arrange,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (progress) => setFrame({ from, progress }),
      onComplete: done,
    });
    function interrupt() {
      transition.stop();
      setFrame(undefined);
      finish?.();
    }
    window.addEventListener("pointerdown", interrupt, true);
    window.addEventListener("keydown", interrupt, true);
    return () => {
      transition.stop();
      window.removeEventListener("pointerdown", interrupt, true);
      window.removeEventListener("keydown", interrupt, true);
    };
  }, [start, finish, reduced]);
  return frame && start
    ? layoutFrame(frame.from, nodes, frame.progress)
    : nodes;
}

export function NodeChanges({ nodes }: { nodes: Tile[] }) {
  const reduced = useReducedMotion();
  const previous = useRef(nodes);
  const [changes, setChanges] = useState<{ node: Tile; removed: boolean }[]>(
    [],
  );
  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = nodes;
    if (
      reduced ||
      before === nodes ||
      (before.length === nodes.length &&
        before.every((node, i) => node.id === nodes[i].id))
    )
      return;
    const ids = new Set(nodes.map((n) => n.id));
    const old = new Set(before.map((n) => n.id));
    const changed = [
      ...before
        .filter((n) => !ids.has(n.id) && !n.hidden)
        .map((node) => ({ node, removed: true })),
      ...nodes
        .filter((n) => !old.has(n.id) && !n.hidden)
        .map((node) => ({ node, removed: false })),
    ];
    if (changed.length) setChanges(changed);
  }, [nodes, reduced]);
  if (!changes.length || reduced) return null;
  return (
    <ViewportPortal>
      {changes.map(({ node, removed }, index) => (
        <motion.div
          key={JSON.stringify([node.id, removed])}
          aria-hidden="true"
          className="pointer-events-none absolute grid place-items-center border-2 border-foreground"
          style={{
            left: node.position.x + (tileWidth(node) - faceSize) / 2,
            top: node.position.y,
            width: faceSize,
            height: tileHeight(node) - captionHeight,
            borderRadius: nodeDesign(node.data.kind).borderRadius,
            background: removed ? "var(--card)" : "transparent",
          }}
          initial={{ opacity: 0.8, scale: removed ? 1 : 0.88 }}
          animate={{ opacity: 0, scale: removed ? 0.68 : 1.22 }}
          transition={{ duration: removed ? 0.16 : 0.3, ease: "easeOut" }}
          onAnimationComplete={
            index === changes.length - 1 ? () => setChanges([]) : undefined
          }
        >
          {removed && <Glyph kind={node.data.kind} />}
        </motion.div>
      ))}
    </ViewportPortal>
  );
}
