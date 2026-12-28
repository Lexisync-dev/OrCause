import {
  Button,
  Input,
  Popover,
  PopoverContent,
  PopoverTrigger,
  toast,
} from "@workflow/ui";
import { Bookmark, Columns3, Link2, X } from "lucide-react";
import { useState } from "react";
import { type Column, optionalColumns, type Preset } from "./views";

export function CopyLink({ path, label }: { path: string; label: string }) {
  return (
    <Button
      title={label}
      aria-label={label}
      size="icon-sm"
      variant="ghost"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(
            new URL(path, location.origin).href,
          );
          toast.success("Link copied");
        } catch {
          toast.error(
            "Clipboard unavailable. Copy the address from your browser.",
          );
        }
      }}
    >
      <Link2 />
    </Button>
  );
}

export function ViewTools({
  url,
  hidden,
  presets,
  update,
  apply,
}: {
  url: string;
  hidden: Column[];
  presets: Preset[];
  update: (next: { hidden: Column[]; presets: Preset[] }) => void;
  apply: (p: Preset) => void;
}) {
  const [name, setName] = useState("");
  const [open, toggle] = useState(false);
  return (
    <>
      <Popover open={open} onOpenChange={toggle}>
        <PopoverTrigger asChild>
          <Button variant="outline">
            <Bookmark />
            Views
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="end"
          aria-label="Saved views"
          className="grid max-w-[92vw] gap-3"
        >
          <strong className="text-sm">Saved in this browser</strong>
          <div className="max-h-52 overflow-y-auto empty:hidden">
            {presets.map((p) => (
              <div key={p.name} className="flex items-center">
                <Button
                  variant="ghost"
                  className="min-w-0 flex-1 justify-start"
                  onClick={() => {
                    apply(p);
                    toggle(false);
                  }}
                >
                  <span className="truncate">{p.name}</span>
                </Button>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label={`Remove ${p.name}`}
                  onClick={() =>
                    update({ hidden, presets: presets.filter((v) => v !== p) })
                  }
                >
                  <X />
                </Button>
              </div>
            ))}
          </div>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!name.trim()) return;
              update({
                hidden,
                presets: [
                  { name: name.trim(), url, hidden },
                  ...presets.filter((p) => p.name !== name.trim()),
                ],
              });
              setName("");
              toggle(false);
            }}
          >
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Name this view"
              aria-label="View name"
              maxLength={48}
            />
            <Button disabled={!name.trim()} type="submit">
              {presets.some((p) => p.name === name.trim()) ? "Replace" : "Save"}
            </Button>
          </form>
        </PopoverContent>
      </Popover>
      <Popover>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            size="icon"
            title="Visible columns"
            aria-label="Visible columns"
          >
            <Columns3 />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="end"
          aria-label="Visible columns"
          className="grid w-48 gap-3 text-sm"
        >
          {optionalColumns.map((c) => (
            <label key={c} className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={!hidden.includes(c)}
                onChange={(e) =>
                  update({
                    presets,
                    hidden: e.target.checked
                      ? hidden.filter((x) => x !== c)
                      : [...hidden, c],
                  })
                }
              />
              {c}
            </label>
          ))}
        </PopoverContent>
      </Popover>
      <CopyLink path={url} label="Copy filter link" />
    </>
  );
}
