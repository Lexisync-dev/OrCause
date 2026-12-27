import { definitions } from "@workflow/node-definitions";
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "@workflow/ui";
import { CornerDownLeft } from "lucide-react";
import type { RefObject } from "react";
import type { Tile } from "../model/graph";
import { Glyph } from "./NodeGlyph";

export function NodeSearch({
  search,
  nodes,
  jump,
}: {
  search?: RefObject<HTMLInputElement | null>;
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
