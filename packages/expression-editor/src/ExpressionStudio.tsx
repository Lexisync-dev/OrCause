import { autocompletion, completionKeymap } from "@codemirror/autocomplete";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import {
  Decoration,
  EditorView,
  keymap,
  MatchDecorator,
  ViewPlugin,
  type ViewUpdate,
} from "@codemirror/view";
import {
  completeFields,
  editingReference,
  formatExpression,
  inspectExpression,
  signatures,
} from "@workflow/expressions";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  useOverlayMotion,
} from "@workflow/ui";
import { Braces, ListTree, SquareFunction, WandSparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { referenceOptions } from "./expression-editor";
import {
  type PreviewData,
  type PreviewSnapshot,
  previewContext,
  previewExpression,
} from "./expression-preview";
import { FieldMapper } from "./FieldMapper";
import { createFieldDrag } from "./field-mapping";
import { CompareSamples, ReferenceValues, Snippets } from "./StudioTools";
import { expandSnippet, signatureAt } from "./studio-tools";

const tokens = new MatchDecorator({
  regexp:
    /\{\{|\}\}|\$(?:json|node|execution)\b|\b(?:upper|lower|trim|length)(?=\()|["'][^"']*["']/g,
  decoration: (m) =>
    Decoration.mark({
      class: m[0].startsWith("$")
        ? "text-syntax-field font-semibold"
        : "text-syntax-keyword",
    }),
});
const highlight = ViewPlugin.fromClass(
  class {
    decorations;
    constructor(view: EditorView) {
      this.decorations = tokens.createDeco(view);
    }
    update(update: ViewUpdate) {
      this.decorations = tokens.updateDeco(update, this.decorations);
    }
  },
  { decorations: (p) => p.decorations },
);
type Props = ReturnType<typeof referenceOptions> & {
  nodeId: string;
  data: PreviewData;
  mapped?: PreviewSnapshot;
  initial: string;
  close: () => void;
  apply: (text: string) => void;
};
export default function ExpressionStudio({
  initial,
  mapped,
  nodeId,
  data,
  ancestors,
  options,
  upstream,
  apply,
  close,
}: Props) {
  const overlay = useOverlayMotion("dialog", close);
  const [text, set] = useState(initial);
  const [caret, setCaret] = useState(0);
  const submit = useRef<HTMLButtonElement>(null);
  const format = useRef<HTMLButtonElement>(null);
  const editor = useRef<EditorView | null>(null);
  const [host, mount] = useState<HTMLDivElement | null>(null);
  const [dragged] = useState(createFieldDrag);
  const [context] = useState(() => ({
    data,
    ancestors,
    options,
    nodeId,
    mapped,
  }));
  useEffect(() => {
    if (!host) return;
    const view = new EditorView({
      parent: host,
      doc: initial,
      extensions: [
        history(),
        EditorView.lineWrapping,
        EditorView.domEventHandlers({
          dragover(e) {
            if (!e.dataTransfer || !dragged.accepts(e.dataTransfer))
              return false;
            e.preventDefault();
            return true;
          },
          drop(e, v) {
            if (!e.dataTransfer) return false;
            const path = dragged.drop(e.dataTransfer, context.mapped);
            if (!path) return false;
            e.preventDefault();
            const pos =
              v.posAtCoords({ x: e.clientX, y: e.clientY }) ??
              v.state.selection.main.head;
            v.dispatch({ changes: { from: pos, insert: `{{ ${path} }}` } });
            return true;
          },
        }),
        highlight,
        EditorView.decorations.compute(["doc"], (state) => {
          const { issue } = inspectExpression(
            state.doc.toString(),
            context.ancestors,
          );
          return issue && issue.to > issue.from
            ? Decoration.set([
                Decoration.mark({ class: "cm-invalid-reference" }).range(
                  issue.from,
                  issue.to,
                ),
              ])
            : Decoration.none;
        }),

        EditorView.contentAttributes.of({ "aria-label": "Expression code" }),
        EditorView.theme({
          "&": {
            minHeight: "4rem",
            maxHeight: "min(13rem,32dvh)",
            padding: "6px 8px",
            background: "var(--card)",
            color: "var(--foreground)",
          },
          ".cm-tooltip": {
            background: "var(--muted)",
            color: "var(--foreground)",
          },
          ".cm-scroller": { fontFamily: "var(--font-data)", overflow: "auto" },
          "&.cm-focused": { outline: "none" },
          ".cm-invalid-reference": {
            textDecoration: "underline wavy var(--destructive)",
            textUnderlineOffset: "4px",
          },
          ".cm-content": { caretColor: "var(--foreground)" },
        }),
        autocompletion({
          override: [
            (ctx) => {
              const source = ctx.state.doc.toString();
              try {
                const fields = completeFields(
                  source,
                  ctx.pos,
                  previewContext(
                    context.nodeId,
                    context.data.source,
                    context.data.override,
                  ),
                  context.ancestors,
                );
                if (fields.length)
                  return {
                    from: fields[0].start,
                    to: fields[0].end,
                    filter: false,
                    options: fields.map((f) => ({
                      label: f.key,
                      detail: f.type,
                      apply: f.insert + (f.close ? " }}" : ""),
                    })),
                  };
              } catch {}
              const word = ctx.matchBefore(/[a-zA-Z$]+/);
              if (!word && !ctx.explicit) return null;
              const from = word?.from ?? ctx.pos;
              const inside = !!editingReference(source, from);
              return {
                from,
                options: [
                  ...Object.entries(signatures).map(([label, detail]) => ({
                    label,
                    detail,
                    apply: inside ? `${label}($json)` : `{{ ${label}($json) }}`,
                  })),
                  ...context.options.map((o) => ({
                    label: o.value.slice(3, -3),
                    detail: o.label,
                    apply: inside ? o.value.slice(3, -3) : o.value,
                  })),
                ],
              };
            },
          ],
        }),
        keymap.of([
          {
            key: "Mod-Enter",
            run: () => {
              submit.current?.click();
              return true;
            },
          },
          {
            key: "Alt-Shift-f",
            run: () => {
              format.current?.click();
              return true;
            },
          },
          ...completionKeymap,
          ...defaultKeymap,
          ...historyKeymap,
        ]),
        EditorView.updateListener.of((u) => {
          if (u.selectionSet || u.docChanged)
            setCaret(u.state.selection.main.head);
          if (u.docChanged) set(u.state.doc.toString());
        }),
      ],
    });
    editor.current = view;
    view.focus();
    return () => view.destroy();
  }, [host, initial, context, dragged]);
  function insert(value: string) {
    const view = editor.current;
    if (view) {
      view.dispatch(view.state.replaceSelection(value));
      view.focus();
    }
  }
  const { ranges, issue } = inspectExpression(text, ancestors);
  const signature = signatureAt(text, caret);
  function select({ from, to }: { from: number; to: number }) {
    const view = editor.current;
    view?.dispatch({
      selection: { anchor: from, head: to },
      scrollIntoView: true,
    });
    view?.focus();
  }
  let formatted = text;
  try {
    if (!issue) formatted = formatExpression(text);
  } catch {
    /* Extra spacing would exceed the limit. */
  }
  function tidy() {
    const view = editor.current;
    if (!view || formatted === text) return;
    view.dispatch({
      changes: { from: 0, to: view.state.doc.length, insert: formatted },
    });
    view.focus();
  }
  function snippet(key: string) {
    const view = editor.current;
    if (!view) return;
    const selection = view.state.selection.main;
    const value = expandSnippet(
      key,
      view.state.sliceDoc(selection.from, selection.to),
    );
    const active = editingReference(view.state.doc.toString(), selection.from);
    insert(
      active && selection.to <= active.end - 2 ? value.slice(3, -3) : value,
    );
  }
  const result = previewExpression(
    text,
    nodeId,
    ancestors,
    data.source,
    data.override,
  );
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) overlay.dismiss();
      }}
    >
      <DialogContent
        {...overlay.contentProps}
        className="flex flex-col gap-0 p-0 overflow-hidden sm:max-w-4xl"
      >
        <DialogTitle className="flex items-center gap-2 border-b px-5 py-4 text-base">
          <Braces size={18} />
          Edit expression
        </DialogTitle>
        <DialogDescription className="sr-only">
          Ctrl + Space for suggestions. Ctrl or ⌘ + Enter to apply. Escape
          discards edits.
        </DialogDescription>
        <div className="grid min-h-0 overflow-y-auto md:grid-cols-[minmax(0,1.55fr)_minmax(18rem,1fr)]">
          <section className="min-w-0 space-y-3 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <code className="text-xs text-muted-foreground">
                {signature ?? "Expression"}
              </code>
              <Button
                ref={format}
                type="button"
                variant="ghost"
                size="sm"
                disabled={formatted === text}
                onClick={tidy}
                title="Alt + Shift + F"
              >
                <WandSparkles />
                Format
              </Button>
            </div>
            <div
              ref={mount}
              className="overflow-hidden rounded-lg border border-input font-mono text-sm focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/20"
            />
            <div className="flex flex-wrap justify-between gap-1 text-xs text-muted-foreground">
              <span>Ctrl + Space for suggestions</span>
              <span>{text.length} / 4096</span>
            </div>
            <div className="space-y-2 border-t pt-4">
              <h3 className="flex items-center gap-2 text-sm font-medium">
                Live preview
                {!issue && result.type && (
                  <span className="text-xs text-muted-foreground">
                    {result.type}
                  </span>
                )}
              </h3>
              {issue && (
                <button
                  type="button"
                  className="block w-full rounded-md bg-destructive/5 p-3 text-left text-xs text-destructive hover:underline"
                  onClick={() => select(issue)}
                >
                  Go to error · {issue.message}
                </button>
              )}
              {!issue && (
                <pre
                  aria-live="polite"
                  className="max-h-40 overflow-auto whitespace-pre-wrap wrap-anywhere rounded-lg bg-muted p-3 text-sm"
                >
                  {result.error || result.text}
                </pre>
              )}
            </div>
            {!issue && (
              <ReferenceValues
                {...{ ranges, text, nodeId, data, ancestors, select }}
              />
            )}
            <CompareSamples
              source={text}
              nodeId={nodeId}
              ancestors={ancestors}
            />
          </section>
          <aside className="min-w-0 border-t bg-muted/20 px-4 pt-2 pb-4 text-sm md:border-t-0 md:border-l">
            <Tabs animated defaultValue="fields" className="min-w-0 gap-3">
              <TabsList aria-label="Expression tools" className="w-full">
                <TabsTrigger value="fields">
                  <ListTree />
                  Fields
                </TabsTrigger>
                <TabsTrigger value="functions">
                  <SquareFunction />
                  Functions
                </TabsTrigger>
              </TabsList>
              <TabsContent
                value="functions"
                forceMount
                className="data-[state=inactive]:hidden"
              >
                <Snippets insert={snippet} />
              </TabsContent>
              <TabsContent
                value="fields"
                forceMount
                className="data-[state=inactive]:hidden"
              >
                <FieldMapper
                  snapshot={mapped}
                  upstream={upstream}
                  insert={(path) => insert(`{{ ${path} }}`)}
                  drag={(path, transfer) => {
                    if (path && transfer && mapped)
                      dragged.start(path, mapped, transfer);
                    else dragged.cancel();
                  }}
                />
              </TabsContent>
            </Tabs>
          </aside>
        </div>
        <footer className="flex items-center justify-end gap-2 border-t p-3 sm:px-5">
          <span className="mr-auto hidden text-xs text-muted-foreground sm:inline">
            Ctrl / ⌘ + Enter to apply
          </span>
          <Button variant="ghost" onClick={() => overlay.dismiss()}>
            Cancel
          </Button>
          <Button
            ref={submit}
            disabled={!!issue}
            onClick={() => overlay.dismiss(() => apply(text))}
          >
            Apply expression
          </Button>
        </footer>
      </DialogContent>
    </Dialog>
  );
}
