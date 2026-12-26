import { responseHeaders } from "@workflow/node-definitions";
import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  DialogTrigger,
  JsonEditor,
  Label,
  ListEditor,
} from "@workflow/ui";
import { useState } from "react";

type Row = { key: string; value: string };
function readRows(value: string) {
  try {
    const data = JSON.parse(value);
    if (!data || typeof data !== "object" || Array.isArray(data)) return;
    const rows = Object.entries(data);
    if (rows.some(([, v]) => typeof v !== "string")) return;
    return rows.map(([key, v]) => ({ key, value: v as string }));
  } catch {
    return;
  }
}
export function serializeHeaders(rows: Row[]) {
  const next = Object.fromEntries(rows.map(({ key, value }) => [key, value]));
  if (Object.keys(next).length !== rows.length) return;
  try {
    responseHeaders(next);
    return JSON.stringify(next, null, 2);
  } catch {
    return;
  }
}
export function ResponseHeaders({
  id,
  label,
  value,
  change,
}: {
  id: string;
  label: string;
  value: string;
  change: (next: string) => void;
}) {
  const [rows, setRows] = useState<Row[]>([]);
  const original = readRows(value);
  const json = serializeHeaders(rows);
  return (
    <div className="grid min-w-0 gap-2">
      <Label htmlFor={id}>{label}</Label>
      <JsonEditor
        id={id}
        value={value}
        onValueChange={change}
        className="min-h-24 font-mono"
      />
      <Dialog
        onOpenChange={(open) => {
          if (open && original) setRows(original);
        }}
      >
        <DialogTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!original}
          >
            Edit header rows
          </Button>
        </DialogTrigger>
        <DialogContent className="max-h-[85dvh] overflow-y-auto">
          <DialogTitle>Response headers</DialogTitle>
          <DialogDescription>
            Use up to eight unique X-Workflow-* names with 1–256 printable ASCII
            characters per value.
          </DialogDescription>
          <ListEditor
            label="Name and value"
            keyed
            limit={8}
            rows={rows}
            change={setRows}
          />
          {!json && (
            <small role="alert" className="text-destructive">
              Check name prefixes, duplicates and empty values.
            </small>
          )}
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="ghost">Cancel</Button>
            </DialogClose>
            <DialogClose asChild>
              <Button
                disabled={!json}
                onClick={() => {
                  if (json) change(json);
                }}
              >
                Apply headers
              </Button>
            </DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {!original && (
        <small>Enter a JSON object with string values to edit rows.</small>
      )}
    </div>
  );
}
