import type { PlaygroundKind } from "@workflow/contracts";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
  TooltipProvider,
  toast,
} from "@workflow/ui";
import { useConnection, useReactFlow } from "@xyflow/react";
import {
  BoxSelect,
  ClipboardPaste,
  Copy,
  CopyPlus,
  Focus,
  Keyboard,
  Magnet,
  Redo2,
  Save,
  Scissors,
  Trash2,
  Undo2,
  Workflow,
  X,
} from "lucide-react";
import { Fragment, useEffect, useEffectEvent } from "react";
import s from "../builder.module.css";
import { ArrangeMenu } from "../canvas/AlignmentControls";
import { AddNote, GroupAction } from "../canvas/AnnotationsLayer";
import { fitOptions } from "../canvas/Canvas";
import { CanvasButton } from "../canvas/CanvasButton";
import { CanvasMenu, type MenuTarget } from "../canvas/CanvasMenu";
import { insertionIssue, selectedGroup, type Tile } from "../model/graph";
import { useBuilderStore } from "../stores/useBuilderStore";
import { type EditorCommand, shortcut, shortcuts } from "./shortcuts";

const entries = [
  ["undo", "Undo", Undo2],
  ["redo", "Redo", Redo2],
  ["autoLayout", "Auto-layout", Workflow],
  ["selectAll", "Select all nodes", BoxSelect],
  ["clearSelection", "Clear selection", X],
  ["copy", "Copy", Copy],
  ["cut", "Cut", Scissors],
  ["paste", "Paste", ClipboardPaste],
  ["duplicate", "Duplicate", CopyPlus],
  ["delete", "Delete selection", Trash2],
  ["save", "Save workflow", Save],
] as const;

export function EditorControls({
  menu,
  closeMenu,
  add,
  inspect,
  save,
  afterEdit,
  disabled,
  canSave,
}: {
  menu: MenuTarget | null;
  closeMenu: () => void;
  add: (kind: PlaygroundKind, at: Tile["position"]) => void;
  inspect: () => void;
  save: () => void;
  afterEdit: (fit: boolean, previous?: Tile[]) => void;
  disabled: boolean;
  canSave: boolean;
}) {
  const flow = useReactFlow<Tile>();
  const connecting = useConnection((c) => c.inProgress);
  const state = useBuilderStore((s) => s);
  const { nodes, edges, clipboard, actions } = state;
  const group = selectedGroup(state);
  const count = group.nodes.length;
  const errors = {
    paste: clipboard && insertionIssue(state, clipboard),
    duplicate: insertionIssue(state, group),
  };
  const enabled: Record<EditorCommand, boolean> = {
    undo: state.canUndo,
    redo: state.canRedo,
    autoLayout: nodes.length > 1 && !nodes.some((n) => n.dragging),
    selectAll: !!nodes.length,
    clearSelection:
      !connecting &&
      !nodes.some((n) => n.dragging) &&
      (!!count || edges.some((e) => e.selected)),
    copy: !!count,
    cut: !!count,
    paste: !!clipboard && !errors.paste,
    duplicate: !!count && !errors.duplicate,
    delete: !!count || edges.some((e) => e.selected),
    save: canSave,
  };
  function execute(command: EditorCommand, at?: Tile["position"]) {
    if (disabled || !enabled[command]) return;
    switch (command) {
      case "save":
        return save();
      case "autoLayout":
        if (!actions.autoLayout()) {
          toast.error(
            "Fix cycles or invalid connections before using auto-layout.",
          );
          return;
        }
        return afterEdit(true, nodes);
      case "clearSelection":
        return actions.clearSelection();
      case "selectAll":
        return actions.selectAll();
      case "copy":
        actions.copy();
        toast.success(count === 1 ? "Node copied" : `${count} nodes copied`);
        return;
      case "paste":
        actions.paste(at);
        break;
      case "delete":
        actions.removeSelected();
        break;
      case "duplicate":
        actions.duplicate();
        break;
      default:
        actions[command]();
    }
    afterEdit((command === "paste" && !at) || command === "duplicate");
  }
  const handle = useEffectEvent((event: KeyboardEvent) => {
    const command = shortcut(event);
    if (!command || disabled || menu) return;
    const target = event.target;
    if (
      target instanceof Element &&
      (target.closest(
        'input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"],[role="menu"],[role="dialog"],[role="alertdialog"]',
      ) ||
        target.closest("[data-action]"))
    )
      return;
    if (window.getSelection()?.isCollapsed === false) return;
    if (
      command === "delete" &&
      target instanceof Element &&
      target.closest('button,a,[role="tab"]')
    )
      return;
    if ((command === "paste" || command === "duplicate") && errors[command]) {
      event.preventDefault();
      if (!event.repeat) toast.error(errors[command]);
      return;
    }
    if (
      !enabled[command] &&
      command !== "duplicate" &&
      command !== "save" &&
      command !== "undo" &&
      command !== "redo"
    )
      return;
    event.preventDefault();
    if (!event.repeat || command === "undo" || command === "redo")
      execute(command);
  });
  useEffect(() => {
    function listener(event: KeyboardEvent) {
      handle(event);
    }
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);
  const modifier = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl+";
  const hint = (id: EditorCommand) =>
    id === "clearSelection"
      ? shortcuts[id]
      : id === "delete"
        ? "Delete"
        : id === "autoLayout"
          ? shortcuts[id]
          : modifier + shortcuts[id];
  function command(id: EditorCommand, at?: Tile["position"]) {
    const entry = entries.find(([key]) => key === id);
    if (!entry) return null;
    const [, label, Icon] = entry;
    return (
      <DropdownMenuItem
        variant={id === "delete" ? "destructive" : "default"}
        disabled={disabled || !enabled[id]}
        onSelect={() => execute(id, at)}
      >
        <Icon />
        {label}
        <DropdownMenuShortcut>{hint(id)}</DropdownMenuShortcut>
      </DropdownMenuItem>
    );
  }
  return (
    <TooltipProvider delayDuration={250} disableHoverableContent>
      <div className={s.editTools}>
        {menu && !disabled && (
          <CanvasMenu
            target={menu}
            close={closeMenu}
            command={command}
            add={add}
            inspect={inspect}
            afterEdit={afterEdit}
          />
        )}
        {count > 1 && (
          <fieldset className={s.groupTools} aria-label="Selection actions">
            <span className={s.selectionCount} role="status">
              {count} selected
            </span>
            <CanvasButton
              aria-label="Focus selection"
              disabled={disabled}
              onClick={() =>
                void flow.fitView({ ...fitOptions, nodes: group.nodes })
              }
            >
              <Focus />
            </CanvasButton>
            <GroupAction disabled={disabled} />
            <ArrangeMenu count={count} disabled={disabled} />
            {entries
              .filter(
                ([id]) =>
                  id === "copy" || id === "duplicate" || id === "delete",
              )
              .map(([id, label, Icon]) => {
                const description = `${id === "delete" ? "Delete" : label} ${count} nodes`;
                return (
                  <CanvasButton
                    key={id}
                    aria-label={description}
                    hint={
                      (id === "duplicate" && errors.duplicate) ||
                      `${description} (${hint(id)})`
                    }
                    disabled={disabled || !enabled[id]}
                    onClick={() => execute(id)}
                  >
                    <Icon />
                  </CanvasButton>
                );
              })}
            <CanvasButton
              hint="Clear selection (Esc)"
              aria-label="Clear selection"
              disabled={disabled || !enabled.clearSelection}
              onClick={() => execute("clearSelection")}
            >
              <X />
            </CanvasButton>
          </fieldset>
        )}
        {entries.slice(0, 3).map(([id, label, Icon]) => (
          <CanvasButton
            key={id}
            data-divider={id === "autoLayout" ? "" : undefined}
            disabled={disabled || !enabled[id]}
            hint={`${label} (${hint(id)})`}
            aria-label={label}
            onClick={() => execute(id)}
          >
            <Icon />
          </CanvasButton>
        ))}
        <AddNote disabled={disabled} />
        <CanvasButton
          aria-label="Snap to nodes"
          aria-pressed={state.snapping}
          disabled={disabled}
          hint={
            state.snapping
              ? "Snap to nodes is on · Hold Alt to bypass"
              : "Snap to nodes is off · Click to enable"
          }
          className={s.magnet}
          onClick={actions.toggleSnapping}
        >
          <Magnet />
        </CanvasButton>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <CanvasButton
              aria-label="Editor shortcuts"
              data-divider=""
              disabled={disabled}
            >
              <Keyboard />
            </CanvasButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <p className="px-2 py-1.5 text-xs text-muted-foreground">
              Shift + drag to box select. {modifier === "⌘" ? "⌘" : "Ctrl"} +
              click to toggle nodes.
            </p>
            {entries.map(([id]) => (
              <Fragment key={id}>
                {(id === "autoLayout" || id === "save") && (
                  <DropdownMenuSeparator />
                )}
                {command(id)}
              </Fragment>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </TooltipProvider>
  );
}
