import { definitions } from "@workflow/node-definitions";
import {
  Button,
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
  Input,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  toast,
} from "@workflow/ui";
import { useReactFlow, type Viewport } from "@xyflow/react";
import {
  Bookmark,
  ChevronRight,
  Compass,
  CornerDownLeft,
  Maximize,
  SlidersHorizontal,
  Trash2,
  Workflow,
} from "lucide-react";
import { useReducedMotion } from "motion/react";
import { type RefObject, useId, useRef, useState } from "react";
import { usePreferences } from "../../../lib/stores/preferences";
import s from "../builder.module.css";
import type { Tile } from "../model/graph";
import { Glyph } from "../nodes/NodeGlyph";
import { useBuilderStore } from "../stores/useBuilderStore";
import { CanvasButton } from "./CanvasButton";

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
  const search = useRef<HTMLInputElement>(null);
  const [marks, save] = useState(new Map<string, Viewport>());
  const flow = useReactFlow();
  const reduced = useReducedMotion();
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
        <CanvasButton
          size="sm"
          className={s.navigator}
          aria-label="Navigate canvas"
          aria-describedby={summaryId}
          hint={`Navigate canvas · ${description}`}
        >
          <Compass aria-hidden="true" className="size-[17px]" />
          <span id={summaryId} role="status">
            {description}
          </span>
        </CanvasButton>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        aria-label="Navigate canvas"
        collisionPadding={10}
        sideOffset={8}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          search.current?.focus();
        }}
        className="w-[min(22rem,calc(100vw-20px))] overflow-hidden p-0"
      >
        <Tabs
          defaultValue="nodes"
          className="max-h-[min(28rem,var(--radix-popover-content-available-height))] gap-0"
        >
          <TabsList
            aria-label="Canvas navigation"
            variant="line"
            className="w-full shrink-0 gap-0 border-b px-1"
          >
            <TabsTrigger value="nodes" className="px-1 text-xs">
              <Workflow />
              Nodes
            </TabsTrigger>
            <TabsTrigger value="view" className="px-1 text-xs">
              <SlidersHorizontal />
              View
            </TabsTrigger>
            <TabsTrigger value="bookmarks" className="px-1 text-xs">
              <Bookmark />
              Bookmarks
            </TabsTrigger>
          </TabsList>
          <TabsContent
            value="nodes"
            className="flex min-h-0 flex-col"
            tabIndex={-1}
          >
            <NodeSearch
              search={search}
              nodes={nodes}
              jump={(node) => {
                fold([]);
                show(false);
                requestAnimationFrame(
                  () =>
                    void flow.fitView({
                      nodes: [node],
                      maxZoom: 1.1,
                      duration: reduced ? 0 : 220,
                    }),
                );
              }}
            />
          </TabsContent>
          <TabsContent
            value="view"
            className="min-h-0 overflow-y-auto overscroll-contain p-2 text-xs"
          >
            <ViewToggle
              label="Compact canvas"
              checked={compact}
              onChange={(compactCanvas) => {
                if (!update({ compactCanvas }))
                  toast.error("Density changed for this session only.");
              }}
            />
            <ViewToggle
              label="Interactive minimap"
              checked={mini}
              onChange={map}
            />
            <ViewToggle
              label="Right-angle connections"
              checked={square}
              onChange={route}
            />
            <ViewToggle
              label="Focus selection and neighbors"
              checked={focus}
              onChange={isolate}
            />
            {groups.length > 0 && (
              <section className="my-1 border-t pt-2">
                <h3 className="px-2 py-1 text-muted-foreground">Groups</h3>
                {groups.map((group) => {
                  const folded = collapsed.includes(group.id);
                  const disabled = group.nodeIds.some((id) => selected.has(id));
                  return (
                    <Button
                      key={group.id}
                      variant="ghost"
                      size="sm"
                      className="w-full justify-start px-2 text-xs"
                      disabled={disabled}
                      aria-expanded={!folded}
                      title={
                        disabled
                          ? "Deselect group members to collapse"
                          : undefined
                      }
                      onClick={() =>
                        fold(
                          folded
                            ? collapsed.filter((id) => id !== group.id)
                            : [...collapsed, group.id],
                        )
                      }
                    >
                      <ChevronRight className={folded ? "" : "rotate-90"} />
                      <span className="sr-only">
                        {folded ? "Expand" : "Collapse"}
                      </span>
                      <span className="truncate">{group.title || "Group"}</span>
                      <span className="ml-auto text-muted-foreground">
                        {group.nodeIds.length}
                      </span>
                    </Button>
                  );
                })}
              </section>
            )}
            <div className="mt-1 border-t pt-1">
              <Button
                variant="ghost"
                size="sm"
                className="w-full justify-start text-xs"
                onClick={() => {
                  show(false);
                  const el =
                    document.querySelector(".react-flow")?.parentElement;
                  if (el?.requestFullscreen)
                    void el
                      .requestFullscreen()
                      .catch(() => toast.error("Fullscreen unavailable"));
                }}
              >
                <Maximize /> Present canvas
                <span className="ml-auto text-muted-foreground">
                  Esc to exit
                </span>
              </Button>
            </div>
          </TabsContent>
          <TabsContent value="bookmarks" className="flex min-h-0 flex-col">
            <Bookmarks marks={marks} save={save} close={() => show(false)} />
          </TabsContent>
        </Tabs>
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

function ViewToggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  const id = useId();
  return (
    <label
      htmlFor={id}
      className="flex min-h-10 cursor-pointer items-center justify-between gap-2 rounded-md px-2 hover:bg-muted"
    >
      {label}
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </label>
  );
}

function NodeSearch({
  search,
  nodes,
  jump,
}: {
  search: RefObject<HTMLInputElement | null>;
  nodes: Tile[];
  jump: (node: Tile) => void;
}) {
  return (
    <Command
      label="Find node"
      className="h-auto min-h-0 rounded-none [&_[data-slot=command-input-wrapper]]:h-11 [&_[data-slot=command-input-wrapper]]:shrink-0"
      filter={(id, term, keywords = []) =>
        [id, ...keywords]
          .join(" ")
          .toLowerCase()
          .includes(term.trim().toLowerCase())
          ? 1
          : 0
      }
    >
      <CommandInput
        ref={search}
        aria-label="Find node"
        placeholder="Find by name, type or ID"
      />
      <CommandList className="max-h-[20.5rem] overscroll-contain p-1">
        <CommandEmpty className="text-xs text-muted-foreground">
          {nodes.length ? "No matching nodes" : "No nodes on this canvas"}
        </CommandEmpty>
        {nodes.map((node) => {
          const { kind, label } = node.data;
          const type = definitions[kind].name;
          const name = label || node.id;
          return (
            <CommandItem
              key={node.id}
              value={node.id}
              keywords={[name, kind, type]}
              title={`${name} · ${type} · ${node.id}`}
              className="group/node h-10 cursor-pointer gap-2.5 rounded-md px-2.5 text-[13px] [&_svg[data-kind]]:size-5!"
              onSelect={() => jump(node)}
            >
              <Glyph kind={kind} />
              <span className="flex-1 truncate font-medium">{name}</span>
              {name !== type && (
                <span className="max-w-[36%] truncate text-xs text-muted-foreground">
                  {type}
                </span>
              )}
              <CornerDownLeft
                aria-hidden="true"
                className="size-3.5 invisible group-data-[selected=true]/node:visible"
              />
            </CommandItem>
          );
        })}
      </CommandList>
    </Command>
  );
}

function Bookmarks({
  marks,
  save,
  close,
}: {
  marks: Map<string, Viewport>;
  save: (marks: Map<string, Viewport>) => void;
  close: () => void;
}) {
  const flow = useReactFlow();
  const reduced = useReducedMotion();
  const [name, title] = useState("");
  return (
    <>
      {" "}
      <form
        className="flex items-center gap-2 border-b p-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (!name.trim()) return;
          save(new Map(marks).set(name.trim(), flow.getViewport()));
          title("");
        }}
      >
        <Input
          aria-label="Bookmark name"
          maxLength={50}
          placeholder="Name this view"
          className="h-8 text-sm"
          value={name}
          onChange={(e) => title(e.target.value)}
        />
        <Button size="sm" type="submit" disabled={!name.trim()}>
          Save
        </Button>
      </form>
      <div className="min-h-0 overflow-y-auto overscroll-contain p-1">
        {!marks.size && (
          <p className="px-4 py-5 text-center text-xs text-muted-foreground">
            Save your current position and zoom for this session.
          </p>
        )}
        {[...marks].map(([label, view]) => (
          <div className="flex items-center gap-1" key={label}>
            <Button
              size="sm"
              variant="ghost"
              className="min-w-0 flex-1 justify-start text-xs"
              onClick={() => {
                void flow.setViewport(view, { duration: reduced ? 0 : 180 });
                close();
              }}
            >
              <Bookmark />
              <span className="truncate">{label}</span>
              <span className="ml-auto text-muted-foreground">
                {Math.round(view.zoom * 100)}%
              </span>
            </Button>
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label={`Remove ${label}`}
              onClick={() => {
                const next = new Map(marks);
                next.delete(label);
                save(next);
              }}
            >
              <Trash2 />
            </Button>
          </div>
        ))}
      </div>
    </>
  );
}
