import { Button, Input, Textarea } from "@workflow/ui";
import { Star } from "lucide-react";
import { useState } from "react";
import { type PreviewData, previewExpression } from "./expression-preview";
import { compareSamples, snippets } from "./studio-tools";

const storageKey = "workflow.expression.favorites.v1";
function favorites() {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
    return snippets
      .filter((s) => Array.isArray(saved) && saved.includes(s.key))
      .map((s) => s.key);
  } catch {
    return [];
  }
}
export function Snippets({ insert }: { insert: (key: string) => void }) {
  const [query, setQuery] = useState("");
  const [pinned, setPinned] = useState(favorites);
  function toggle(key: string) {
    const next = pinned.includes(key)
      ? pinned.filter((x) => x !== key)
      : [...pinned, key];
    setPinned(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      /* Session only. */
    }
  }
  const matches = snippets
    .filter((s) =>
      `${s.title} ${s.detail} ${s.key}`
        .toLowerCase()
        .includes(query.toLowerCase()),
    )
    .sort(
      (a, b) => Number(pinned.includes(b.key)) - Number(pinned.includes(a.key)),
    );
  return (
    <section className="space-y-2">
      <h3 className="font-medium">Functions and snippets</h3>
      <Input
        type="search"
        aria-label="Search snippets"
        placeholder="Find a function or snippet"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div className="max-h-48 overflow-auto">
        {matches.map((s) => (
          <div key={s.key} className="flex items-start gap-1 border-b py-1">
            <button
              type="button"
              className="min-w-0 flex-1 rounded p-1 text-left hover:bg-muted"
              onClick={() => insert(s.key)}
            >
              <code className="text-xs">{s.title}</code>
              <small className="block text-muted-foreground">{s.detail}</small>
            </button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label={`Favorite ${s.key}`}
              aria-pressed={pinned.includes(s.key)}
              onClick={() => toggle(s.key)}
            >
              <Star fill={pinned.includes(s.key) ? "currentColor" : "none"} />
            </Button>
          </div>
        ))}
        {!matches.length && (
          <p className="text-xs text-muted-foreground">No snippets match.</p>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        Select a full reference to wrap it in a function or add a default.
      </p>
    </section>
  );
}

type Range = { from: number; to: number };
export function ReferenceValues({
  ranges,
  text,
  nodeId,
  data,
  ancestors,
  select,
}: {
  ranges: Range[];
  text: string;
  nodeId: string;
  data: PreviewData;
  ancestors: string[];
  select: (range: Range) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <details
      onToggle={(e) => setOpen(e.currentTarget.open)}
      className="text-sm"
    >
      <summary className="cursor-pointer">
        Reference values ({ranges.length})
      </summary>
      {open &&
        ranges.map((range) => {
          const source = text.slice(range.from, range.to);
          const result = previewExpression(
            source,
            nodeId,
            ancestors,
            data.source,
            data.override,
          );
          return (
            <button
              type="button"
              key={range.from}
              className="grid w-full gap-1 border-b py-2 text-left hover:bg-muted"
              onClick={() => select(range)}
            >
              <code className="break-all text-xs">{source}</code>
              <span className="break-all text-xs text-muted-foreground">
                {result.error ?? `${result.type} · ${result.text}`}
              </span>
            </button>
          );
        })}
    </details>
  );
}
export function CompareSamples({
  source,
  nodeId,
  ancestors,
}: {
  source: string;
  nodeId: string;
  ancestors: string[];
}) {
  const [samples, setSamples] = useState("");
  const preview = samples
    ? compareSamples(samples, source, nodeId, ancestors)
    : undefined;
  return (
    <details className="space-y-2 text-sm">
      <summary className="cursor-pointer">Compare sample inputs</summary>
      <p className="text-xs text-muted-foreground">
        Enter up to ten input objects. These samples stay in this dialog and
        have no upstream outputs.
      </p>
      <Textarea
        aria-label="Sample inputs"
        className="font-mono text-xs"
        maxLength={32768}
        placeholder='[{"name":"Ada"}, {"name":null}, {}]'
        value={samples}
        onChange={(e) => setSamples(e.target.value)}
      />
      {preview?.error && <p role="status">{preview.error}</p>}
      <ol className="max-h-40 overflow-auto">
        {preview?.results?.map((result, index) => (
          <li
            key={`sample-${String(index + 1)}`}
            className="grid grid-cols-[5rem_1fr] gap-2 border-t py-2 text-xs"
          >
            <span>Input {index + 1}</span>
            <code className="break-all">
              {result.error ?? `${result.type} · ${result.text}`}
            </code>
          </li>
        ))}
      </ol>
    </details>
  );
}
