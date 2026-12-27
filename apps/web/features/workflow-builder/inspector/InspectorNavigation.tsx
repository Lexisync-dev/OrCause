import {
  definitions,
  inputPorts,
  outputPorts,
} from "@workflow/node-definitions";
import {
  Button,
  motionPresets,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@workflow/ui";
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
} from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import type { Draft, Tile } from "../model/graph";
import { Glyph } from "../nodes/NodeGlyph";
import { NodeSearch } from "../nodes/NodeSearch";
import styles from "./InspectorNavigation.module.css";

type Navigation = {
  graph: Pick<Draft, "nodes" | "edges">;
  navigate: (id: string) => void;
};

function name({ data }: Tile) {
  return data.label.trim() || definitions[data.kind].name;
}

export function InspectorNavigation({
  graph: { nodes },
  node,
  navigate,
}: Navigation & { node?: Tile }) {
  const [open, setOpen] = useState(false);
  const reduced = useReducedMotion();
  const index = nodes.findIndex((n) => n.id === node?.id);
  return (
    <nav aria-label="Node navigation" className={styles.navigation}>
      <Button
        size="icon-sm"
        variant="ghost"
        title="Previous node"
        aria-label="Previous node"
        disabled={index <= 0}
        onClick={() => navigate(nodes[index - 1].id)}
      >
        <ChevronLeft />
      </Button>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            aria-label="Switch node"
            title="Switch node"
          >
            <motion.span
              key={index}
              initial={reduced ? false : { opacity: 0, y: 3 }}
              animate={{ opacity: 1, y: 0 }}
              transition={motionPresets.enter}
            >
              {index < 0
                ? "Choose a node"
                : `Node ${index + 1} of ${nodes.length}`}
            </motion.span>
            <ChevronsUpDown />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          side="top"
          collisionPadding={10}
          className="w-[min(19rem,90vw)] p-0 overflow-hidden [&_[data-slot=command-list]]:max-h-[min(42dvh,18rem)]"
        >
          <NodeSearch
            nodes={nodes}
            jump={(next) => {
              setOpen(false);
              navigate(next.id);
            }}
          />
        </PopoverContent>
      </Popover>
      <Button
        size="icon-sm"
        variant="ghost"
        title="Next node"
        aria-label="Next node"
        disabled={index >= nodes.length - 1}
        onClick={() => navigate(nodes[index + 1].id)}
      >
        <ChevronRight />
      </Button>
      <span className="sr-only" role="status">
        {node &&
          `Inspecting ${name(node)}, node ${index + 1} of ${nodes.length}`}
      </span>
    </nav>
  );
}

export function InspectorLinks({
  node,
  graph,
  navigate,
}: Navigation & { node: Tile }) {
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const inputs = graph.edges.filter((e) => e.target === node.id);
  const outputs = graph.edges.filter((e) => e.source === node.id);
  return (
    <div className={styles.links}>
      {(
        [
          ["Incoming", inputs, ArrowDownLeft],
          ["Outgoing", outputs, ArrowUpRight],
        ] as const
      ).map(([heading, edges, Icon]) => {
        const incoming = heading === "Incoming";
        return (
          <section key={heading} aria-label={heading}>
            <h3>
              <Icon size={15} />
              {heading}
              <span>{edges.length}</span>
            </h3>
            {edges.length === 0 && (
              <p>No {heading.toLowerCase()} connections</p>
            )}
            {edges.map((edge) => {
              const source = byId.get(edge.source);
              const target = byId.get(edge.target);
              if (!source || !target) return null;
              const neighbor = incoming ? source : target;
              const output = outputPorts(
                source.data.kind,
                source.data.config,
              ).find((p) => p.id === (edge.sourceHandle ?? "out"));
              const input = inputPorts(target.data.kind).find(
                (p) => p.id === (edge.targetHandle ?? "in"),
              );
              const route = [
                output && output.label !== "out" ? output.label : null,
                input?.id !== "in" ? input?.label : null,
              ]
                .filter(Boolean)
                .join(" → ");
              return (
                <button
                  type="button"
                  key={edge.id}
                  title={`${name(neighbor)} · ${neighbor.id}`}
                  onClick={() => navigate(neighbor.id)}
                >
                  <Glyph kind={neighbor.data.kind} />
                  <span className={styles.destination}>
                    <span>{name(neighbor)}</span>
                    {route && (
                      <small>
                        {output?.color && (
                          <i
                            aria-hidden="true"
                            style={{ backgroundColor: output.color }}
                          />
                        )}
                        {route}
                      </small>
                    )}
                  </span>
                  <ChevronRight size={14} />
                </button>
              );
            })}
          </section>
        );
      })}
    </div>
  );
}
