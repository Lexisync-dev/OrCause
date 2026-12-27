import {
  Button,
  Input,
  Popover,
  PopoverContent,
  PopoverTrigger,
  toast,
} from "@workflow/ui";
import { useReactFlow, type Viewport } from "@xyflow/react";
import { Compass } from "lucide-react";
import { useId, useState } from "react";
import { usePreferences } from "../../../lib/stores/preferences";
import s from "../builder.module.css";
import type { Tile } from "../model/graph";
import { useBuilderStore } from "../stores/useBuilderStore";

export function useNavigation(
  nodes: Tile[],
  edges: ReadonlyArray<{ source: string; target: string }>,
  executionLabel?: string,
) {
  const groups = useBuilderStore((s) => s.annotations).filter(
    (a) => a.type === "group",
  );
  const [collapsed, fold] = useState<string[]>([]);
  const compact = usePreferences((s) => s.compactCanvas);
  const update = usePreferences((s) => s.update);
  const [mini, map] = useState(false);
  const [square, route] = useState(false);
  const [focus, isolate] = useState(false);
  const [open, show] = useState(false);
  const [query, search] = useState("");
  const [name, title] = useState("");
  const [marks, save] = useState(new Map<string, Viewport>());
  const flow = useReactFlow();
  const selected = new Set(nodes.filter((n) => n.selected).map((n) => n.id));
  const hidden = new Set(
    groups
      .filter(
        (g) =>
          collapsed.includes(g.id) && !g.nodeIds.some((id) => selected.has(id)),
      )
      .flatMap((g) => g.nodeIds),
  );
  const adjacent = new Set(selected);
  if (focus && selected.size)
    for (const e of edges) {
      if (selected.has(e.source) || selected.has(e.target)) {
        adjacent.add(e.source);
        adjacent.add(e.target);
      }
    }
  const summaryId = useId();
  const summary =
    selected.size > 1
      ? `${selected.size} selected`
      : (executionLabel ??
        `${nodes.length} ${nodes.length === 1 ? "node" : "nodes"} · ${edges.length} ${edges.length === 1 ? "connection" : "connections"}`);
  const description = hidden.size
    ? `${hidden.size} hidden · ${summary}`
    : summary;
  const panel = (
    <Popover open={open} onOpenChange={show}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          className={s.navigator}
          aria-label="Navigate canvas"
          aria-describedby={summaryId}
          title={`Navigate canvas · ${description}`}
        >
          <Compass aria-hidden="true" className="size-[17px]" />
          <span id={summaryId} role="status">
            {description}
          </span>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        aria-label="Navigate canvas"
        collisionPadding={10}
        className="grid max-h-[min(70dvh,var(--radix-popover-content-available-height))] w-72 grid-cols-1 gap-3 overflow-auto text-xs"
      >
        <Input
          type="search"
          aria-label="Find node"
          placeholder="Search by name, type or ID"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <div className="grid max-h-36 grid-cols-1 overflow-auto">
          {nodes
            .filter((n) =>
              [n.id, n.data.label, n.data.kind]
                .join(" ")
                .toLowerCase()
                .includes(query.toLowerCase()),
            )
            .map((n) => (
              <button
                type="button"
                className="truncate rounded p-1.5 text-left hover:bg-muted"
                key={n.id}
                onClick={() => {
                  fold([]);
                  show(false);
                  requestAnimationFrame(
                    () =>
                      void flow.fitView({
                        nodes: [n],
                        maxZoom: 1.1,
                        duration: 220,
                      }),
                  );
                }}
              >
                {n.data.label || n.id} · {n.data.kind}
              </button>
            ))}
        </div>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={compact}
            onChange={() => {
              if (!update({ compactCanvas: !compact }))
                toast.error("Density changed for this session only.");
            }}
          />
          Compact canvas
        </label>
        <p className="text-muted-foreground">
          Compact hides secondary details and tightens auto-layout. Hold Space
          to pan.
        </p>
        {groups.map((g) => (
          <button
            key={g.id}
            type="button"
            disabled={g.nodeIds.some((id) => selected.has(id))}
            title="Deselect group members to collapse"
            onClick={() =>
              fold(
                collapsed.includes(g.id)
                  ? collapsed.filter((id) => id !== g.id)
                  : [...collapsed, g.id],
              )
            }
          >
            {collapsed.includes(g.id) ? "Expand" : "Collapse"}{" "}
            {g.title || "group"} · {g.nodeIds.length}
          </button>
        ))}
        <label>
          <input type="checkbox" checked={mini} onChange={() => map(!mini)} />{" "}
          Interactive minimap
        </label>
        <label>
          <input
            type="checkbox"
            checked={square}
            onChange={() => route(!square)}
          />{" "}
          Right-angle connections
        </label>
        <label>
          <input
            type="checkbox"
            checked={focus}
            onChange={() => isolate(!focus)}
          />{" "}
          Focus selection and neighbors
        </label>
        <div className="flex gap-1">
          <Input
            aria-label="Bookmark name"
            maxLength={50}
            placeholder="Bookmark this view"
            value={name}
            onChange={(e) => title(e.target.value)}
          />
          <Button
            size="sm"
            disabled={!name.trim()}
            onClick={() => {
              save(new Map(marks).set(name.trim(), flow.getViewport()));
              title("");
            }}
          >
            Save
          </Button>
        </div>
        {[...marks].map(([label, view]) => (
          <div className="flex justify-between gap-1" key={label}>
            <button
              type="button"
              className="truncate underline"
              onClick={() => {
                void flow.setViewport(view, { duration: 180 });
                show(false);
              }}
            >
              {label}
            </button>
            <button
              type="button"
              onClick={() => {
                const next = new Map(marks);
                next.delete(label);
                save(next);
              }}
            >
              Remove
            </button>
          </div>
        ))}
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            show(false);
            const el = document.querySelector(".react-flow")?.parentElement;
            if (el?.requestFullscreen)
              void el
                .requestFullscreen()
                .catch(() => toast.error("Fullscreen unavailable"));
          }}
        >
          Present canvas · Esc to exit
        </Button>
      </PopoverContent>
    </Popover>
  );
  return {
    panel,
    hidden,
    mini,
    compact,
    square,
    collapsed,
    visible:
      !hidden.size && (!focus || !selected.size)
        ? nodes
        : nodes.map((n) =>
            hidden.has(n.id)
              ? { ...n, hidden: true }
              : focus && selected.size && !adjacent.has(n.id)
                ? { ...n, style: { ...n.style, opacity: 0.23 } }
                : n,
          ),
  };
}
