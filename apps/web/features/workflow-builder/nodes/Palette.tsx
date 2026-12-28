import type { PlaygroundKind } from "@workflow/contracts";
import { definitions } from "@workflow/node-definitions";
import {
  Button,
  Input,
  motionPresets,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@workflow/ui";
import { ChevronRight, Clock3, Plus, Search, Star, X } from "lucide-react";
import {
  AnimatePresence,
  motion,
  useIsPresent,
  useReducedMotion,
} from "motion/react";
import { type ReactNode, type RefObject, useEffect, useState } from "react";
import { type PaletteDrag, usePaletteDrag } from "../canvas/usePaletteDrag";
import { usePalettePreferences } from "../stores/palette-preferences";
import { Glyph } from "./NodeGlyph";
import { catalog } from "./node-catalog";
import { descriptions } from "./node-descriptions";
import s from "./palette.module.css";
export function Palette({
  search,
  drag,
  add,
  close,
}: {
  search: RefObject<HTMLInputElement | null>;
  drag: PaletteDrag;
  add: (kind: PlaygroundKind) => void;
  close: () => void;
}) {
  const [query, setQuery] = useState("");
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const { favorites, recent, toggle, load } = usePalettePreferences();
  useEffect(load, [load]);
  const { handlers, ghost } = usePaletteDrag(drag, add);
  const term = query.trim().toLowerCase();
  const groups = term
    ? catalog.map(({ title, kinds }) => ({
        title,
        kinds: kinds.filter((kind) =>
          `${definitions[kind].name} ${descriptions[kind]} ${title}`
            .toLowerCase()
            .includes(term),
        ),
      }))
    : [
        { title: "Favorites", kinds: favorites },
        {
          title: "Recently used",
          kinds: recent.filter((kind) => !favorites.includes(kind)),
        },
        ...catalog,
      ];

  function clear() {
    setQuery("");
    search.current?.focus();
  }

  return (
    <section aria-label="Node palette" className={s.palette}>
      {ghost}
      <div className={s.head}>
        <div className={s.heading}>
          <h2>Nodes</h2>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Close nodes"
            onClick={close}
          >
            <X />
          </Button>
        </div>
        <div className={s.search}>
          <Search size={15} />
          <Input
            ref={search}
            placeholder="Search nodes"
            aria-label="Search nodes"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape" && query) {
                e.preventDefault();
                e.stopPropagation();
                clear();
              }
            }}
          />
          {query && (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Clear search"
              onClick={clear}
            >
              <X />
            </Button>
          )}
        </div>
      </div>
      <div className={s.list} key={term}>
        <TooltipProvider delayDuration={350} disableHoverableContent>
          {groups.map(({ title, kinds }) => {
            if (!kinds.length) return null;
            const open = !!term || !collapsed.includes(title);
            const label = (
              <>
                {title}
                <span>{kinds.length}</span>
              </>
            );
            return (
              <div className={s.group} key={title}>
                <h3>
                  {term ? (
                    label
                  ) : (
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() =>
                        setCollapsed(
                          open
                            ? [...collapsed, title]
                            : collapsed.filter((t) => t !== title),
                        )
                      }
                    >
                      <ChevronRight size={14} />
                      {title === "Favorites" && <Star size={13} />}
                      {title === "Recently used" && <Clock3 size={13} />}
                      {label}
                    </button>
                  )}
                </h3>
                <AnimatePresence initial={false}>
                  {open && (
                    <PaletteRows key={title}>
                      {kinds.map((kind) => {
                        const { name } = definitions[kind];
                        const favorite = favorites.includes(kind);
                        const action = favorite
                          ? `Remove ${name} from favorites`
                          : `Favorite ${name}`;
                        return (
                          <div className={s.row} key={kind}>
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <button
                                  type="button"
                                  className={s.choice}
                                  {...handlers(kind)}
                                  aria-label={`Add ${name}`}
                                >
                                  <Glyph kind={kind} />
                                  <span>{name}</span>
                                  <Plus size={15} />
                                </button>
                              </TooltipTrigger>
                              {!ghost && (
                                <TooltipContent
                                  side="right"
                                  sideOffset={44}
                                  className="pointer-events-none max-w-60"
                                >
                                  {descriptions[kind]}
                                </TooltipContent>
                              )}
                            </Tooltip>
                            <button
                              className={s.star}
                              type="button"
                              title={action}
                              aria-label={action}
                              onClick={() => toggle(kind)}
                              data-favorite={favorite}
                            >
                              <Star
                                size={14}
                                fill={favorite ? "currentColor" : "none"}
                              />
                            </button>
                          </div>
                        );
                      })}
                    </PaletteRows>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </TooltipProvider>
        {!groups.some((group) => group.kinds.length) && (
          <div className={s.empty} role="status">
            No matching nodes
            <Button variant="link" size="sm" onClick={clear}>
              Clear search
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}

function PaletteRows({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion();
  const present = useIsPresent();
  return (
    <motion.div
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: "auto", opacity: 1 }}
      exit={{ height: 0, opacity: 0 }}
      transition={
        reduced
          ? motionPresets.instant
          : present
            ? motionPresets.enter
            : motionPresets.exit
      }
      className="overflow-hidden"
      inert={!present}
    >
      {children}
    </motion.div>
  );
}
