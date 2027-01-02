"use client";
import { isConnector } from "@workflow/node-definitions";
import "@xyflow/react/dist/style.css";
import type { Dependency } from "@workflow/contracts";
import { Button } from "@workflow/ui";
import {
  Background,
  type Edge,
  Handle,
  type Node,
  type NodeProps,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
} from "@xyflow/react";
import {
  AlertTriangle,
  ArrowUpRight,
  KeyRound,
  Maximize,
  Minus,
  Plus,
  Workflow,
} from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { Glyph } from "../workflow-builder/nodes/NodeGlyph";
import s from "./explorer.module.css";
import { layoutReferences, nodeLink } from "./impact";

type Card = Node<
  {
    name: string;
    subtitle: string;
    role: "workflow" | "binding" | "resource";
    broken: boolean;
    target?: string;
    onTrace?: () => void;
    href?: string;
    kind?: string;
    active?: boolean;
  },
  "reference"
>;
function ReferenceCard({ data: d }: NodeProps<Card>) {
  const Icon = d.broken
    ? AlertTriangle
    : d.role === "workflow" || d.subtitle === "Workflow"
      ? Workflow
      : KeyRound;
  const content = (
    <>
      {d.kind === "manual" ||
      d.kind === "schedule" ||
      d.kind === "webhook" ||
      d.kind === "waitForWebhook" ||
      d.kind === "errorTrigger" ||
      d.kind === "subWorkflow" ||
      d.kind === "github" ||
      d.kind === "driveTrigger" ||
      d.kind === "gmailTrigger" ||
      d.kind === "sheetsTrigger" ||
      d.kind === "notionTrigger" ||
      d.kind === "slackTrigger" ||
      d.kind === "githubTrigger" ||
      (d.kind && isConnector(d.kind)) ||
      d.kind === "redis" ||
      d.kind === "mongodb" ||
      d.kind === "mysql" ||
      d.kind === "postgres" ||
      d.kind === "mongodbTrigger" ||
      d.kind === "mysqlTrigger" ||
      d.kind === "postgresTrigger" ||
      d.kind === "googleDrive" ||
      d.kind === "googleSheets" ||
      d.kind === "gmailSend" ||
      d.kind === "slackSend" ||
      d.kind === "httpRequest" ? (
        <Glyph kind={d.kind} />
      ) : (
        <Icon />
      )}
      <span>
        <strong>{d.name}</strong>
        <small>
          {d.broken ? "Unavailable · " : ""}
          {d.subtitle}
        </small>
      </span>
      {d.href && <ArrowUpRight />}
    </>
  );
  return (
    <div
      className={`nodrag nopan ${s.card}`}
      data-broken={d.broken}
      data-active={d.active}
    >
      {d.role !== "workflow" && (
        <Handle type="target" position={Position.Left} />
      )}
      {d.href ? (
        <Link
          href={d.href}
          title={`Open ${d.name}`}
          aria-label={`Open node ${d.name}`}
        >
          {content}
        </Link>
      ) : d.onTrace ? (
        <button
          type="button"
          aria-label={d.name}
          onClick={d.onTrace}
          title={`Trace impact of ${d.name}`}
        >
          {content}
        </button>
      ) : (
        <div>{content}</div>
      )}
      {d.role !== "resource" && d.target && (
        <Handle type="source" position={Position.Right} />
      )}
    </div>
  );
}
const types = { reference: ReferenceCard };
function ViewControls() {
  const flow = useReactFlow();
  return (
    <div className={s.controls}>
      {[
        { name: "Zoom out", Icon: Minus, run: () => flow.zoomOut() },
        { name: "Zoom in", Icon: Plus, run: () => flow.zoomIn() },
        {
          name: "Fit dependencies",
          Icon: Maximize,
          run: () => flow.fitView({ padding: 0.14, maxZoom: 1 }),
        },
      ].map(({ name, Icon, run }) => (
        <Button
          key={name}
          title={name}
          aria-label={name}
          variant="ghost"
          size="icon-sm"
          onClick={run}
        >
          <Icon />
        </Button>
      ))}
    </div>
  );
}
export default function DependencyGraph({
  rows,
  impact,
  trace,
}: {
  rows: Dependency[];
  impact: string;
  trace: (id: string) => void;
}) {
  const graph = useMemo(() => {
    const { nodes, columns } = layoutReferences(rows);
    const edges: Edge[] = [];
    const cards: Card[] = columns.map((c) => ({
      id: c.id,
      type: "reference",
      position: { x: c.owner ? 0 : 600, y: c.y },
      data: {
        role: c.owner ? "workflow" : "resource",
        name: c.name,
        subtitle: c.kind,
        active: c.trace === impact && !!impact,
        broken: c.broken,
        onTrace: c.trace ? () => trace(c.trace) : undefined,
        target: c.owner ? "binding" : undefined,
      },
    }));
    for (const { id, y, row, owner, target } of nodes) {
      cards.push({
        id,
        type: "reference",
        position: { x: 300, y },
        data: {
          role: "binding",
          name: row.label || row.node,
          kind: row.kind,
          subtitle: `v${row.version} · ${row.active ? "Active" : "Latest"}`,
          broken: row.broken,
          href: nodeLink(row),
          target,
        },
      });
      edges.push({
        id: `from-${id}`,
        source: owner,
        target: id,
        style: { stroke: "var(--muted-foreground)" },
      });
      if (target)
        edges.push({
          id: `to-${id}`,
          source: id,
          target,
          style: {
            stroke: row.broken
              ? "var(--destructive)"
              : "var(--muted-foreground)",
            strokeDasharray: row.broken ? "5 4" : undefined,
          },
        });
    }
    return { nodes: cards, edges };
  }, [rows, impact, trace]);
  return (
    <section
      aria-label="Dependency graph"
      className={s.canvas}
      style={{ height: `clamp(310px,${rows.length * 96 + 90}px,70vh)` }}
    >
      <ReactFlowProvider
        key={JSON.stringify(
          rows.map((r) => [
            r.workflowId,
            r.version,
            r.node,
            r.credentialId,
            r.sourceId,
          ]),
        )}
      >
        <ReactFlow
          {...graph}
          nodeTypes={types}
          nodesDraggable={false}
          nodesConnectable={false}
          elementsSelectable={false}
          nodesFocusable={false}
          edgesFocusable={false}
          fitView
          fitViewOptions={{ padding: 0.14, maxZoom: 1 }}
          minZoom={0.18}
          maxZoom={1.6}
          zoomOnScroll={false}
          proOptions={{ hideAttribution: true }}
        >
          <Background gap={18} size={1} color="var(--border)" />
        </ReactFlow>
        <ViewControls />
      </ReactFlowProvider>
    </section>
  );
}
