import { definitions } from "@workflow/node-definitions";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  toast,
} from "@workflow/ui";
import { Glyph } from "../nodes/NodeGlyph";
import { useBuilderStore } from "../stores/useBuilderStore";
import {
  compatibleEndpoints,
  compatibleNodes,
  type OpenEnd,
} from "./connections";
import type { Point } from "./palette-drop";

export function ConnectionPicker({
  end,
  position,
  replaceId,
  close,
  complete,
}: {
  end: OpenEnd;
  position: Point;
  replaceId?: string;
  close: () => void;
  complete: (created: boolean) => void;
}) {
  const state = useBuilderStore((s) => s);
  const anchor = state.nodes.find((n) => n.id === end.nodeId);
  const choices = replaceId ? [] : compatibleNodes(state, end);
  const existing = compatibleEndpoints(state, end, replaceId).filter(
    (o) => o.edge.id !== replaceId,
  );
  function finish(ok: boolean, created = false) {
    if (!ok) {
      toast.error("This port is no longer available.");
      return;
    }
    close();
    complete(created);
  }
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) close();
      }}
    >
      <DialogContent className="max-w-[min(28rem,94vw)] gap-0 overflow-hidden p-0">
        <DialogTitle className="truncate pl-4 pr-10 pt-4 text-sm">
          {replaceId ? "Reroute" : "Connect"}{" "}
          {end.side === "source" ? "from" : "to"}{" "}
          {anchor && (anchor.data.label || definitions[anchor.data.kind].name)}
        </DialogTitle>
        <DialogDescription className="px-4 pt-1 pb-2 text-xs">
          {replaceId
            ? "Choose a compatible replacement port."
            : "Select an existing port or add a connected node."}
        </DialogDescription>
        <Command className="[&_svg[data-kind]]:size-5">
          <CommandInput
            placeholder="Search nodes and ports…"
            aria-label="Search nodes and ports"
          />
          <CommandList className="max-h-[min(54dvh,24rem)]">
            <CommandEmpty>
              {state.edges.length >= 80 && !replaceId
                ? "80 connection limit reached"
                : "No compatible ports found"}
            </CommandEmpty>
            {!!existing.length && (
              <CommandGroup heading="On canvas">
                {existing.map(({ edge, label, kind, id }) => (
                  <CommandItem
                    key={edge.id}
                    value={edge.id}
                    keywords={[label, definitions[kind].name]}
                    onSelect={() =>
                      finish(
                        replaceId
                          ? state.actions.reconnect(replaceId, {
                              ...edge,
                              sourceHandle: edge.sourceHandle ?? "out",
                              targetHandle: edge.targetHandle ?? "in",
                            })
                          : state.actions.connect(
                              edge.source,
                              edge.target,
                              edge.sourceHandle ?? "out",
                              edge.targetHandle ?? "in",
                            ),
                      )
                    }
                  >
                    <Glyph kind={kind} />
                    <span className="truncate">{label}</span>
                    <span className="text-muted-foreground text-xs ml-auto">
                      {id.slice(0, 6)}
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {!!choices.length && (
              <CommandGroup heading="Add node">
                {choices.map((choice) => (
                  <CommandItem
                    key={choice.kind + choice.port}
                    value={choice.label}
                    onSelect={() =>
                      finish(state.actions.extend(end, choice, position), true)
                    }
                  >
                    <Glyph kind={choice.kind} />
                    {choice.label}
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
