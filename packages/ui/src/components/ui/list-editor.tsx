"use client";
import { Plus, X } from "lucide-react";
import { Button } from "./button";
import { Input } from "./input";

type Row = { key: string; value: string };
export function ListEditor({
  label,
  rows,
  keyed = false,
  change,
  limit = 100,
}: {
  label: string;
  rows: readonly Row[];
  keyed?: boolean;
  change: (next: Row[]) => void;
  limit?: number;
}) {
  const update = (i: number, patch: Partial<Row>) =>
    change(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  return (
    <fieldset className="min-w-0 space-y-2 text-sm">
      <legend className="mb-2 font-medium">{label}</legend>
      {rows.map((row, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: Controlled rows have no stable ID and allow duplicate strings.
        <div key={i} className="flex items-center gap-1">
          {keyed && (
            <Input
              aria-label={`Key ${i + 1}`}
              placeholder="Key"
              value={row.key}
              onChange={(e) => update(i, { key: e.target.value })}
            />
          )}
          <Input
            aria-label={`Value ${i + 1}`}
            placeholder="Value"
            value={row.value}
            onChange={(e) => update(i, { value: e.target.value })}
          />
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            aria-label={`Remove row ${i + 1}`}
            onClick={() => change(rows.filter((_, j) => i !== j))}
          >
            <X />
          </Button>
        </div>
      ))}
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={rows.length >= limit}
        onClick={() => change([...rows, { key: "", value: "" }])}
      >
        <Plus />
        Add row
      </Button>
    </fieldset>
  );
}
