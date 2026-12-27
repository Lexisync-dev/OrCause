import {
  compatible,
  type Field,
  type Mapping,
  type MappingRow,
  readMapping,
  type Transform,
  transforms,
} from "@workflow/data-mapping";
import { referenceOptions } from "@workflow/expression-editor";
import {
  Button,
  Choice,
  ChoiceOption,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  Input,
} from "@workflow/ui";
import { ArrowRight, ListTree, Plus, Trash2 } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import type { Draft, Tile } from "../model/graph";
import css from "./MappingField.module.css";
import {
  discover,
  previewMapping,
  suggestRows,
  targetFields,
} from "./mapping-preview";
import { useNodeInput } from "./NodeInput";

type Props = {
  node: Tile;
  graph: Pick<Draft, "nodes" | "edges">;
  change: (config: Record<string, string>) => void;
};
function existing(config: Record<string, string>): Mapping | undefined {
  if (config.valueMode !== "mapping") return;
  try {
    return readMapping(config.value);
  } catch {
    return;
  }
}

export function MappingField(props: Props) {
  const [open, setOpen] = useState(false);
  const config = props.node.data.config;
  const active = config.valueMode === "mapping";
  const plan = existing(config);
  return (
    <div className="grid gap-2" data-parameter="mapping">
      {active && (
        <span className="text-xs text-muted-foreground">
          {plan
            ? (plan.each ? "Array of objects" : "Object") +
              " · " +
              plan.rows.length +
              " mapped fields"
            : "Invalid mapping · rebuild to repair"}
        </span>
      )}
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={() => setOpen(true)}
      >
        <ListTree />
        {active ? "Edit mapping" : "Build mapping"}
      </Button>
      {active && (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => {
            if (
              window.confirm("Replace the mapping with an empty JSON object?")
            )
              props.change({ ...config, valueMode: "fixed", value: "{}" });
          }}
        >
          Use fixed value
        </Button>
      )}
      {open && (
        <MappingDialog {...props} initial={plan} close={() => setOpen(false)} />
      )}
    </div>
  );
}

type Rule = MappingRow & { id: number };
function MappingDialog({
  node,
  graph,
  change,
  initial,
  close,
}: Props & { initial?: Mapping; close: () => void }) {
  const { data, available } = useNodeInput(node);
  const { nodes, edges } = graph;
  const { ancestors } = useMemo(
    () => referenceOptions(node.id, { nodes, edges }),
    [node.id, nodes, edges],
  );
  const { config } = node.data;
  const [rows, setRows] = useState<Rule[]>(
    () => initial?.rows.map((r, id) => ({ ...r, id })) ?? [],
  );
  const nextId = useRef(rows.length);
  const [each, setEach] = useState(initial?.each ?? "");
  const [list, setList] = useState(!!initial?.each);
  const [offset, setOffset] = useState(0);
  const [browsers, setBrowsers] = useState<
    Record<string, { query: string; page: number }>
  >({});
  const [draggingField, setDraggingField] = useState(false);
  const [root, setRoot] = useState("$json");
  const dragging = useRef<Field | null>(null);
  const { source: sample, override, snapshot } = data;
  const roots = JSON.stringify(
    available.filter((n) => snapshot?.outputs.has(n.id)).map((n) => n.id),
  );
  const { fields, arrays, count } = useMemo(
    () =>
      discover(
        node.id,
        { source: sample, override },
        list ? each : "",
        JSON.parse(roots),
        offset,
      ),
    [node.id, sample, override, list, each, roots, offset],
  );
  const scope =
    list && root === "$json" ? JSON.stringify([each, offset]) : root;
  const { query, page } = browsers[scope] ?? { query: "", page: 0 };
  function browse(query: string, page: number) {
    setBrowsers({ ...browsers, [scope]: { query, page } });
  }
  const current = useMemo(
    () => fields.filter((f) => f.path.startsWith(root)),
    [fields, root],
  );
  const byPath = useMemo(
    () => new Map(fields.map((field) => [field.path, field])),
    [fields],
  );
  const matches = current.filter((f) =>
    f.path.toLowerCase().includes(query.toLowerCase()),
  );
  const start = Math.min(
    page * 20,
    Math.max(0, Math.floor((matches.length - 1) / 20) * 20),
  );
  const targets = targetFields(config);
  const suggested = suggestRows(current, targets)
    .filter((r) => !rows.some((row) => row.target === r.target))
    .slice(0, 32 - rows.length);
  const source = JSON.stringify({
    version: 1,
    ...(list ? { each } : {}),
    rows: rows.map(({ id, ...row }) => row),
  });
  const preview = useMemo(
    () =>
      previewMapping(source, node.id, { source: sample, override }, ancestors),
    [source, node.id, sample, override, ancestors],
  );
  function add(field?: Field) {
    if (rows.length < 32)
      setRows([
        ...rows,
        {
          id: nextId.current++,
          source: field?.path ?? "",
          target: field?.key ?? "",
          transform: "copy",
        },
      ]);
  }
  function update(row: Rule, patch: Partial<MappingRow>) {
    setRows(rows.map((r) => (r.id === row.id ? { ...row, ...patch } : r)));
  }
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) close();
      }}
    >
      <DialogContent className="max-h-[94dvh] gap-0 overflow-auto p-0 sm:max-w-[min(96vw,1180px)]">
        <header className="grid gap-1 p-5">
          <DialogTitle>Map fields</DialogTitle>
          <DialogDescription>
            {node.data.label} · Applying replaces the current{" "}
            {node.data.kind === "set" ? "field value" : "body"}. Sample data
            stays in the preview.
          </DialogDescription>
        </header>
        <div className={css.workspace} data-dragging={draggingField}>
          <section>
            <h3>Source fields</h3>
            <Choice
              aria-label="Mapping source"
              className="w-full"
              value={root}
              onValueChange={setRoot}
            >
              <ChoiceOption value="$json">
                {list
                  ? "Current item"
                  : data.snapshot
                    ? "Node input"
                    : "Sample input"}
              </ChoiceOption>
              {available
                .filter((n) => data.snapshot?.outputs.has(n.id))
                .map((n) => (
                  <ChoiceOption key={n.id} value={`$node["${n.id}"].json`}>
                    {n.label || n.id}
                  </ChoiceOption>
                ))}
            </Choice>
            <Input
              type="search"
              placeholder="Find a field"
              aria-label="Find a field"
              value={query}
              onChange={(e) => browse(e.target.value, 0)}
            />
            <span className="sr-only" role="status">
              {matches.length} matching fields. {rows.length} of 32
              destinations.
            </span>
            <div
              className={css.fields}
              key={JSON.stringify([scope, start, query])}
            >
              {matches.slice(start, start + 20).map((f) => (
                <button
                  disabled={rows.length >= 32}
                  aria-description={[
                    f.types?.join(" or ") ?? f.type,
                    f.missing ? `missing from ${f.missing} sample items` : "",
                  ]
                    .filter(Boolean)
                    .join(", ")}
                  type="button"
                  key={f.path}
                  title={[
                    f.path,
                    f.types?.join(" / "),
                    f.missing ? `Missing in ${f.missing} sampled items` : "",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  aria-label={`Map ${f.path}`}
                  style={{ paddingLeft: 8 + Math.min(f.depth, 6) * 10 }}
                  draggable
                  onDragStart={(e) => {
                    dragging.current = f;
                    setDraggingField(true);
                    e.dataTransfer.effectAllowed = "copy";
                    e.dataTransfer.setData("text/plain", f.path);
                  }}
                  onDragEnd={() => {
                    dragging.current = null;
                    setDraggingField(false);
                  }}
                  onClick={() => add(f)}
                >
                  <span>{f.key}</span>
                  <small>
                    {f.types && f.types.length > 1
                      ? f.types.join(" / ")
                      : f.type}
                    {f.missing ? " · optional" : ""}
                  </small>
                </button>
              ))}
              {!matches.length && (
                <p>
                  {query
                    ? "No matching fields."
                    : "No fields recorded. Try a sample, select a run or type a path."}
                </p>
              )}
            </div>
            {matches.length > 20 && (
              <div className={css.pager}>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={!start}
                  onClick={() => browse(query, start / 20 - 1)}
                >
                  Prev
                </Button>
                <span role="status">
                  {start + 1}–{Math.min(start + 20, matches.length)} /{" "}
                  {matches.length}
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={start + 20 >= matches.length}
                  onClick={() => browse(query, start / 20 + 1)}
                >
                  Next
                </Button>
              </div>
            )}
            <p>Select a field or drop it on a source path or Add row.</p>
          </section>
          <section>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3>Destinations · {rows.length}/32</h3>
              <Choice
                aria-label="Mapping mode"
                value={list ? "array" : "object"}
                onValueChange={(v) => {
                  setList(v === "array");
                  setOffset(0);
                  setRoot("$json");
                  if (!each) setEach(arrays[0] ?? "");
                }}
              >
                <ChoiceOption value="object">Single object</ChoiceOption>
                <ChoiceOption value="array">Map each item</ChoiceOption>
              </Choice>
            </div>
            {list && (
              <>
                <Input
                  aria-label="Array path"
                  placeholder="$json.items"
                  value={each}
                  onChange={(e) => {
                    setEach(e.target.value);
                    setOffset(0);
                  }}
                  list="mapping-arrays"
                />
                <datalist id="mapping-arrays">
                  {arrays.map((path) => (
                    <option value={path} key={path}>
                      {path}
                    </option>
                  ))}
                </datalist>
                {count > 0 && (
                  <div className={css.pager}>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={!offset}
                      onClick={() => setOffset(offset - 25)}
                    >
                      Previous items
                    </Button>
                    <span role="status">
                      Sampling {offset + 1}–{Math.min(count, offset + 25)} of{" "}
                      {count}
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={offset + 25 >= count}
                      onClick={() => setOffset(offset + 25)}
                    >
                      Next items
                    </Button>
                  </div>
                )}
                <p>
                  $json refers to each item. Mapping applies to the entire
                  array.
                </p>
              </>
            )}
            <div className={css.rows}>
              {!rows.length && (
                <p className="my-6 text-center">
                  Choose a source field or add a row to begin.
                </p>
              )}
              {rows.map((row, index) => {
                const field = byPath.get(row.source);
                const label = String(index + 1);
                return (
                  <div key={row.id} className={css.row}>
                    <div className={css.pair}>
                      <Input
                        aria-label={`Source ${label}`}
                        placeholder="$json.name"
                        value={row.source}
                        onChange={(e) =>
                          update(row, { source: e.target.value })
                        }
                        onDragOver={(e) => {
                          if (dragging.current) e.preventDefault();
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          if (dragging.current)
                            update(row, { source: dragging.current.path });
                          dragging.current = null;
                          setDraggingField(false);
                        }}
                      />
                      <ArrowRight size={14} />
                      <Input
                        aria-label={`Destination ${label}`}
                        placeholder="customer.name"
                        value={row.target}
                        onChange={(e) =>
                          update(row, { target: e.target.value })
                        }
                      />
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        aria-label={`Remove row ${label}`}
                        onClick={() => setRows(rows.filter((r) => r !== row))}
                      >
                        <Trash2 />
                      </Button>
                    </div>
                    <div className="flex items-center gap-2">
                      <Choice
                        aria-label={`Transform ${label}`}
                        value={row.transform}
                        onValueChange={(v) =>
                          update(row, { transform: v as Transform })
                        }
                      >
                        {transforms.map((t) => (
                          <ChoiceOption key={t} value={t}>
                            {t}
                            {field &&
                            (field.types ?? [field.type]).some(
                              (type) => type !== "null" && !compatible(type, t),
                            )
                              ? " · incompatible"
                              : ""}
                          </ChoiceOption>
                        ))}
                      </Choice>
                      <Input
                        aria-label={`Fallback ${label}`}
                        placeholder='Fallback JSON, e.g. "unknown"'
                        value={row.fallback ?? ""}
                        onChange={(e) =>
                          update(row, { fallback: e.target.value || undefined })
                        }
                      />
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={rows.length >= 32}
                onClick={() => add()}
                onDragOver={(e) => {
                  if (dragging.current) e.preventDefault();
                }}
                onDrop={(e) => {
                  if (!dragging.current) return;
                  e.preventDefault();
                  add(dragging.current);
                  dragging.current = null;
                  setDraggingField(false);
                }}
                data-drop="add"
              >
                <Plus />
                Add row
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={!suggested.length}
                onClick={() =>
                  setRows([
                    ...rows,
                    ...suggested.map((r) => ({ ...r, id: nextId.current++ })),
                  ])
                }
              >
                Auto-map {targets.length ? "matching fields" : "top level"} (
                {suggested.length})
              </Button>
            </div>
            <p>
              Use dots for nested destinations. A JSON fallback applies only to
              missing or null values.
            </p>
          </section>
          <section>
            <h3>Live preview</h3>
            {preview.text ? (
              <output aria-label="Mapped output">
                <pre>{preview.text}</pre>
              </output>
            ) : rows.length ? (
              <p
                role="status"
                className={preview.invalid ? "text-destructive" : ""}
              >
                {preview.error}
              </p>
            ) : (
              <p>Mapped output will appear here.</p>
            )}
          </section>
        </div>
        <footer className="flex items-center justify-end gap-2 p-4">
          <Button type="button" variant="outline" onClick={close}>
            Cancel
          </Button>
          <Button
            type="button"
            disabled={preview.invalid}
            onClick={() => {
              change({ ...config, valueMode: "mapping", value: source });
              close();
            }}
          >
            Apply mapping
          </Button>
        </footer>
      </DialogContent>
    </Dialog>
  );
}
