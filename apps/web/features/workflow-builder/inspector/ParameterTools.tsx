import {
  definitions,
  inputPorts,
  outputPorts,
} from "@workflow/node-definitions";
import {
  Button,
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@workflow/ui";
import { BookOpen, Search } from "lucide-react";
import { useRef, useState } from "react";
import type { Tile } from "../model/graph";

// Index the labels of the mounted controls, including specialized editors.
// Never use input values or option text as search terms.
function fields(root: Element) {
  const entries = new Map<HTMLElement, { label: string; tab: string }>();
  for (const label of root.querySelectorAll("label,summary")) {
    const panel = label.closest('[role="tabpanel"]');
    if (!panel || label.closest("[hidden]:not([role=tabpanel])")) continue;
    const el =
      label instanceof HTMLLabelElement
        ? (label.control ??
          (label.htmlFor
            ? document.getElementById(label.htmlFor)
            : label.querySelector("input,textarea,button")))
        : label;
    const text =
      label.tagName === "SUMMARY"
        ? label.querySelector("span")?.firstChild?.textContent
        : label.firstChild?.textContent;
    if (el instanceof HTMLElement && text?.trim())
      entries.set(el, {
        label: text.trim(),
        tab: panel.id.endsWith("-settings") ? "settings" : "parameters",
      });
  }
  return [...entries].map(([element, item]) => ({ ...item, element }));
}

export function ParameterTools({
  node,
  baseline,
  switchTab,
  compact,
}: {
  node: Tile;
  compact: boolean;
  baseline?: Tile["data"];
  switchTab: (value: string) => void;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  const [opened, open] = useState(false);
  const [items, setItems] = useState<ReturnType<typeof fields>>([]);
  const destination = useRef<HTMLElement | null>(null);
  const { kind, config } = node.data;
  const definition = definitions[kind];
  const changes = Object.keys(config).filter(
    (k) => baseline?.kind !== kind || baseline.config[k] !== config[k],
  ).length;
  return (
    <>
      {!compact && changes > 0 && (
        <span
          className="text-[11px] hidden @[340px]:inline whitespace-nowrap text-muted-foreground px-1"
          role="status"
          title="Unsaved parameters"
        >
          {changes} edited
        </span>
      )}
      <Popover
        open={opened}
        onOpenChange={(next) => {
          if (next) {
            const root = ref.current?.closest('[data-slot="tabs"]');
            if (root) setItems(fields(root));
          }
          open(next);
        }}
      >
        <PopoverTrigger asChild>
          <Button
            ref={ref}
            size="icon-sm"
            variant="ghost"
            aria-label="Find parameter"
            title="Find parameter"
          >
            <Search />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="end"
          className="p-0 w-[min(90vw,18rem)]"
          onCloseAutoFocus={(event) => {
            const el = destination.current;
            if (!el) return;
            destination.current = null;
            event.preventDefault();
            requestAnimationFrame(() => {
              for (
                let parent = el.parentElement;
                parent;
                parent = parent.parentElement
              )
                if (parent instanceof HTMLDetailsElement) parent.open = true;
              el.scrollIntoView({ block: "center" });
              (el.querySelector<HTMLElement>("button") ?? el).focus({
                preventScroll: true,
              });
            });
          }}
        >
          <Command>
            <CommandInput
              placeholder="Find parameter…"
              aria-label="Search parameters"
            />
            <CommandList>
              <CommandEmpty>No matching fields</CommandEmpty>
              {items.map(({ element, label, tab }, index) => (
                <CommandItem
                  // biome-ignore lint/suspicious/noArrayIndexKey: This label snapshot is immutable while the picker is open.
                  key={`${tab}-${index}-${label}`}
                  value={`${label} ${tab} ${index}`}
                  onSelect={() => {
                    destination.current = element;
                    switchTab(tab);
                    open(false);
                  }}
                >
                  {label}
                  <span className="ml-auto text-xs text-muted-foreground capitalize">
                    {tab}
                  </span>
                </CommandItem>
              ))}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      {!compact && (
        <Popover>
          <PopoverTrigger asChild>
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label="Node reference"
              title="Node reference"
            >
              <BookOpen />
            </Button>
          </PopoverTrigger>
          <PopoverContent
            align="end"
            className="text-sm space-y-3 max-w-[90vw]"
          >
            <strong>{definition.name}</strong>
            <p>{definition.hint}</p>
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
              <dt>Inputs</dt>
              <dd>
                {inputPorts(kind)
                  .map((p) => p.label)
                  .join(", ") || "Trigger"}
              </dd>
              <dt>Outputs</dt>
              <dd>
                {outputPorts(kind, config)
                  .map((p) => p.label)
                  .join(", ") || "Terminal"}
              </dd>
            </dl>
          </PopoverContent>
        </Popover>
      )}
    </>
  );
}
