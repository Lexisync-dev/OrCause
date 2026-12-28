"use client";
import "@xyflow/react/dist/style.css";
import type { PlaygroundDraft } from "@workflow/contracts";
import { definitions } from "@workflow/node-definitions";
import {
  Background,
  Controls,
  MarkerType,
  Position,
  ReactFlow,
} from "@xyflow/react";
import { useTheme } from "next-themes";
import { useState } from "react";
import { Glyph } from "../workflow-builder/nodes/NodeGlyph";
export default function TemplateGraph({ draft }: { draft: PlaygroundDraft }) {
  const [selected, select] = useState("");
  const { resolvedTheme } = useTheme();
  const step = draft.nodes.find((n) => n.id === selected);
  return (
    <div className="rounded-lg border overflow-hidden">
      <div className="h-72 bg-muted">
        <ReactFlow
          fitView
          minZoom={0.05}
          className={resolvedTheme === "dark" ? "dark" : "light"}
          nodes={draft.nodes.map((n) => ({
            id: n.id,
            position: { x: n.x, y: n.y },
            targetPosition: Position.Left,
            sourcePosition: Position.Right,
            selected: selected === n.id,
            data: {
              label: (
                <span className="flex items-center gap-2">
                  <Glyph kind={n.kind} />
                  <span className="truncate">{n.label}</span>
                </span>
              ),
            },
          }))}
          edges={draft.edges.map((e, index) => ({
            id: String(index),
            source: e.source,
            target: e.target,
            label: e.sourcePort === "out" ? undefined : e.sourcePort,
            markerEnd: { type: MarkerType.ArrowClosed },
          }))}
          onNodeClick={(_, n) => select(n.id)}
          nodesConnectable={false}
          nodesDraggable={false}
          deleteKeyCode={null}
          proOptions={{ hideAttribution: true }}
        >
          <Background />
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>
      <div
        className="p-3 text-xs text-muted-foreground wrap-anywhere"
        aria-live="polite"
      >
        {step
          ? `${step.label} · ${definitions[step.kind].name} · ${draft.edges.filter((e) => e.source === step.id).length} outgoing connections`
          : "Select a step to inspect it. Drag to pan or zoom to explore."}
      </div>
    </div>
  );
}
