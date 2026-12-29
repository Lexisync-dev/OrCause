"use client";
import "@xyflow/react/dist/style.css";
import { Background, Controls, Position, ReactFlow } from "@xyflow/react";
import { Glyph } from "../../workflow-builder/nodes/NodeGlyph";
import type { Template } from "../templates/public-templates";
import d from "./scene.module.css";
import type { Result } from "./simulation";

export default function FullGraph({
  template,
  result,
  selected,
  select,
}: {
  template: Template;
  result: Result;
  selected: string;
  select: (id: string) => void;
}) {
  const active = (id: string) => !!result.frames[id]?.output;
  return (
    <div className={d.flow}>
      <ReactFlow
        className="dark"
        fitView
        fitViewOptions={{ padding: 0.06 }}
        minZoom={0.06}
        nodesDraggable={false}
        nodesConnectable={false}
        deleteKeyCode={null}
        proOptions={{ hideAttribution: true }}
        nodes={template.nodes.map(({ id, label, kind, x, y }) => ({
          id,
          position: { x, y },
          sourcePosition: Position.Right,
          targetPosition: Position.Left,
          selected: id === selected,
          ariaLabel: `${label}, ${active(id) ? "active" : "skipped"}`,
          style: {
            width: 192,
            background: id === selected ? "var(--selection)" : "var(--card)",
            borderColor:
              id === selected
                ? "var(--accent)"
                : active(id)
                  ? "var(--success-edge)"
                  : "var(--input)",
            opacity: active(id) || id === selected ? 1 : 0.64,
          },
          data: {
            label: (
              <span className={d.flowNode}>
                <Glyph kind={kind} />
                {label}
              </span>
            ),
          },
        }))}
        edges={template.edges.map(({ id, source, target, sourcePort }) => ({
          id,
          source,
          target,
          label: sourcePort === "out" ? undefined : sourcePort,
          style:
            active(source) && active(target)
              ? { stroke: "var(--success)", strokeWidth: 3 }
              : { stroke: "var(--trace)", strokeDasharray: "5 6" },
        }))}
        onNodeClick={(_, node) => select(node.id)}
      >
        <Background />
        <Controls showInteractive={false} />
      </ReactFlow>
    </div>
  );
}
