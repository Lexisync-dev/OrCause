"use client";
import { resourceKinds } from "@workflow/contracts";
import {
  Button,
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@workflow/ui";
import {
  ArrowUpRight,
  BookOpen,
  Boxes,
  History,
  KeyRound,
  Play,
  Search,
  Workflow,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { searchWorkspace } from "../../lib/api/actions";
import { useApiQuery } from "../../lib/query/useApi";
import { usePreferences } from "../../lib/stores/preferences";
import { useSavedIds } from "../../lib/stores/useSavedIds";
import { opensCommands } from "./command-shortcut";
import { destination, matches, parseSearch, starters } from "./search";

const destinations = [
  ["New workflow", "/builder?workflow=new"],
  ["Workflows", "/"],
  ["Executions", "/executions"],
  ["Analytics", "/analytics"],
  ["Credentials", "/credentials"],
  ["Dependencies", "/dependencies"],
  ["Notifications", "/notifications"],
  ["Settings", "/settings"],
  ["Templates", "/templates"],
  ["Design system", "/design-system"],
] as const;
export type Action = {
  id: string;
  label: string;
  hint?: string;
  run: () => void;
};
export function Commands({
  builder,
  disabled = false,
  leave,
  groups = [],
}: {
  builder?: { open: boolean; toggle: (v: boolean) => void };
  disabled?: boolean;
  leave?: () => boolean;
  groups?: { title: string; items: Action[] }[];
}) {
  const router = useRouter();
  const shortcut = usePreferences((s) => s.shortcut);
  const [visible, set] = useState(false);
  const open = builder?.open ?? visible;
  const toggle = builder?.toggle ?? set;
  const [text, input] = useState("");
  const [settled, settle] = useState("");
  const remember = usePreferences((s) => s.rememberSearches);
  const recent = useSavedIds("workflow:command:recent", 6);
  const { scope, term, commands } = parseSearch(text);
  const local = scope === "all";
  useEffect(() => {
    if (!open) {
      input("");
      settle("");
      return;
    }
    const timer = setTimeout(() => settle(text), 180);
    return () => clearTimeout(timer);
  }, [open, text]);
  const ready = settled === text;
  const entries = useApiQuery(
    ["workspace-search", scope, term],
    () => searchWorkspace({ scope, term }),
    { enabled: open && ready && !commands, gcTime: 0 },
  );
  const results = commands
    ? []
    : [
        ...(ready ? (entries.data ?? []) : []),
        ...(local || scope === "template" ? starters(term) : []),
      ];
  const icons = {
    workflow: Workflow,
    run: Play,
    node: Boxes,
    credential: KeyRound,
    template: BookOpen,
  };
  const titles = {
    workflow: "Workflows",
    run: "Executions",
    node: "Nodes",
    credential: "Credentials",
    template: "Templates",
  };

  useEffect(() => {
    function keydown(e: KeyboardEvent) {
      if (
        !opensCommands(e, shortcut) ||
        disabled ||
        (!open &&
          document.querySelector(
            '[role="dialog"][data-state="open"],[role="alertdialog"],[role="menu"]',
          ))
      )
        return;
      e.preventDefault();
      toggle(!open);
    }
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, [open, toggle, disabled, shortcut]);
  function go(href: string) {
    if (leave && !leave()) return;
    toggle(false);
    if (builder) window.location.assign(href);
    else router.push(href);
  }
  return (
    <>
      {!builder && (
        <Button
          variant="outline"
          size="sm"
          aria-label="Search commands and workflows"
          aria-keyshortcuts={`Control+${shortcut} Meta+${shortcut}`}
          onClick={() => toggle(true)}
        >
          <Search />
          <span className="hidden sm:inline">Search</span>
          <kbd className="hidden text-xs text-muted-foreground sm:inline">
            Ctrl / ⌘ {shortcut.toUpperCase()}
          </kbd>
        </Button>
      )}
      <Dialog open={open} onOpenChange={toggle}>
        <DialogContent
          showCloseButton={false}
          className="gap-0 overflow-hidden p-0"
        >
          <DialogTitle className="sr-only">Workspace commands</DialogTitle>
          <DialogDescription className="sr-only">
            Use arrow keys to select and Enter to open.
          </DialogDescription>
          <Command shouldFilter={false} loop>
            <CommandInput
              value={text}
              onValueChange={input}
              maxLength={80}
              placeholder={
                builder
                  ? "Find nodes, actions or workflows…"
                  : "Find actions or workflows…"
              }
            />
            <div className="flex flex-wrap gap-1 border-b px-2 py-1.5">
              {[...resourceKinds, ">"].map((k) => (
                <button
                  type="button"
                  className="rounded px-1.5 py-1 text-[11px] text-muted-foreground hover:bg-muted aria-pressed:bg-secondary aria-pressed:text-foreground"
                  key={k}
                  aria-pressed={k === scope || (k === ">" && commands)}
                  onClick={(e) => {
                    input(
                      k === scope || (k === ">" && commands)
                        ? term
                        : `${k === ">" ? ">" : `${k}:`} ${term}`,
                    );
                    e.currentTarget
                      .closest("[cmdk-root]")
                      ?.querySelector("input")
                      ?.focus();
                  }}
                >
                  {k === ">" ? "> actions" : `${k}:`}
                </button>
              ))}
            </div>
            <CommandList className="max-h-[60dvh]">
              <CommandEmpty>
                {!commands && (!ready || entries.isFetching)
                  ? "Searching…"
                  : "No matches"}
              </CommandEmpty>
              {remember && !text && recent.ids.length > 0 && (
                <CommandGroup heading="Recent searches">
                  {recent.ids.map((v) => (
                    <CommandItem
                      key={v}
                      value={`recent ${v}`}
                      onSelect={() => input(v)}
                    >
                      <History />
                      {v}
                    </CommandItem>
                  ))}
                </CommandGroup>
              )}
              {local &&
                groups.map((group) => (
                  <CommandGroup key={group.title} heading={group.title}>
                    {group.items
                      .filter((item) => matches(item.label, term))
                      .map((item) => (
                        <CommandItem
                          key={item.id}
                          value={`${group.title} ${item.id} ${item.label}`}
                          onSelect={() => {
                            toggle(false);
                            item.run();
                          }}
                        >
                          {item.label}
                          <CommandShortcut>{item.hint}</CommandShortcut>
                        </CommandItem>
                      ))}
                  </CommandGroup>
                ))}
              {local && (
                <CommandGroup heading="Navigate">
                  {destinations
                    .filter(([label]) => matches(label, term))
                    .map(([label, url]) => (
                      <CommandItem
                        key={url}
                        value={`Navigate ${label}`}
                        onSelect={() => go(url)}
                      >
                        <ArrowUpRight />
                        {label}
                      </CommandItem>
                    ))}
                </CommandGroup>
              )}
              {resourceKinds.map((kind) => {
                const rows = results.filter((m) => m.kind === kind);
                if (!rows.length) return null;
                const Icon = icons[kind];
                return (
                  <CommandGroup heading={titles[kind]} key={kind}>
                    {rows.map((m) => {
                      const key = `${kind}/${m.owner}/${m.id}`;
                      return (
                        <CommandItem
                          key={key}
                          value={key}
                          onSelect={() => {
                            // Store a reproducible metadata filter, never arbitrary pasted text.
                            if (remember)
                              recent.remember(
                                `${kind}: ${kind === "run" ? m.id.slice(0, 12) : m.label.slice(0, 64)}`,
                              );
                            go(destination(m));
                          }}
                        >
                          <Icon />
                          <span className="truncate">{m.label}</span>
                          <CommandShortcut className="max-w-[52%] truncate">
                            {m.hint} · {m.id.slice(0, 8)}
                          </CommandShortcut>
                        </CommandItem>
                      );
                    })}
                  </CommandGroup>
                );
              })}
            </CommandList>
          </Command>
          <div className="flex items-center gap-3 border-t px-4 py-2 text-xs text-muted-foreground">
            {!commands && (!ready || entries.isPending)
              ? "Searching workspace…"
              : entries.error
                ? "Workspace search unavailable"
                : "↑ ↓ Select · Enter Open · Esc Close"}
            {entries.error && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => void entries.refetch()}
              >
                Retry
              </Button>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
