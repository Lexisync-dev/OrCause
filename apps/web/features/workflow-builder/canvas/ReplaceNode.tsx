import type { PlaygroundKind } from "@workflow/contracts";
import { definitions, isTrigger } from "@workflow/node-definitions";
import {
  Button,
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  toast,
} from "@workflow/ui";
import { useState } from "react";
import { Glyph } from "../nodes/NodeGlyph";
import { useBuilderStore } from "../stores/useBuilderStore";
import { planReplacement } from "./replace-node";

export function ReplaceNode({
  id,
  close,
  complete,
}: {
  id: string;
  close: () => void;
  complete: () => void;
}) {
  const state = useBuilderStore((s) => s);
  const [choice, choose] = useState<PlaygroundKind>();
  const old = state.nodes.find((n) => n.id === id);
  if (!old) return null;
  const kind = old.data.kind;
  const plan = choice && planReplacement(state, id, choice);
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) close();
      }}
    >
      <DialogContent className="max-w-[min(28rem,94vw)]">
        <DialogTitle>
          Replace {old.data.label || definitions[kind].name}
        </DialogTitle>
        <DialogDescription>
          Keep the position, custom name and matching ports. Replacement starts
          with default parameters and clears preview data.
        </DialogDescription>
        {choice ? (
          <>
            <div className="flex items-center gap-2">
              <Glyph kind={choice} />
              {definitions[choice].name}
            </div>
            {plan ? (
              <p className="text-sm" role="status">
                {plan.removed
                  ? `${plan.removed} incompatible connection${plan.removed === 1 ? "" : "s"} will be removed.`
                  : "All connections will be kept."}
              </p>
            ) : (
              <p role="alert">
                This replacement is invalid for the current draft.
              </p>
            )}
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => choose(undefined)}>
                Back
              </Button>
              <Button
                disabled={!plan}
                onClick={() => {
                  if (
                    !plan ||
                    !state.actions.replaceNode(id, choice, plan.removed)
                  )
                    return toast.error(
                      "Connections changed. Review the replacement again.",
                    );
                  close();
                  complete();
                }}
              >
                Replace node
              </Button>
            </div>
          </>
        ) : (
          <Command className="[&_svg[data-kind]]:size-5">
            <CommandInput placeholder="Find a replacement…" />
            <CommandList>
              <CommandEmpty>No matches</CommandEmpty>
              {Object.values(definitions)
                .filter(
                  (d) =>
                    d.type !== kind && isTrigger(d.type) === isTrigger(kind),
                )
                .map((d) => (
                  <CommandItem
                    value={d.name}
                    key={d.type}
                    onSelect={() => choose(d.type)}
                  >
                    <Glyph kind={d.type} />
                    {d.name}
                  </CommandItem>
                ))}
            </CommandList>
          </Command>
        )}
      </DialogContent>
    </Dialog>
  );
}
