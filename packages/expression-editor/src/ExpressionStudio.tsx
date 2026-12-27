import { autocompletion, completionKeymap } from "@codemirror/autocomplete";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import {
  Decoration,
  EditorView,
  keymap,
  lineNumbers,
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
} from "@workflow/ui";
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
        lineNumbers(),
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
            minHeight: "12rem",
            background: "var(--card)",
            color: "var(--foreground)",
          },
          ".cm-gutters, .cm-tooltip": {
            background: "var(--muted)",
            color: "var(--foreground)",
          },
          ".cm-scroller": { fontFamily: "var(--font-data)" },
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
        if (!open) close();
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-auto sm:max-w-5xl">
        <DialogTitle>Edit expression</DialogTitle>
        <DialogDescription>
          Ctrl + Space for suggestions. Ctrl or ⌘ + Enter to apply. Escape
          discards edits.
        </DialogDescription>
        <div className="grid gap-4 md:grid-cols-[2fr_1fr]">
          <section className="min-w-0 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <code className="text-xs text-muted-foreground">
                {signature ?? "Expression"}
              </code>
              <Button
                ref={format}
                type="button"
                variant="outline"
                size="sm"
                disabled={formatted === text}
                onClick={tidy}
                title="Alt + Shift + F"
              >
                Format
              </Button>
            </div>
            <div
              ref={mount}
              className="max-h-72 overflow-auto rounded-lg border font-mono text-sm"
            />
            <span className="text-xs text-muted-foreground">
              {text.length} / 4096
            </span>
            {issue && (
              <button
                type="button"
                className="block text-left text-xs text-destructive underline"
                onClick={() => select(issue)}
              >
                Go to error · {issue.message}
              </button>
            )}
            <h3 className="text-sm font-medium">
              Preview{result.type ? ` · ${result.type}` : ""}
            </h3>
            <pre
              aria-live="polite"
              className="max-h-48 overflow-auto rounded-lg bg-muted p-3 text-sm"
            >
              {issue?.message || result.error || result.text}
            </pre>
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
          <aside className="min-w-0 space-y-4 text-sm">
            <Snippets insert={snippet} />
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
          </aside>
        </div>
        <Button
          ref={submit}
          disabled={!!issue}
          onClick={() => {
            apply(text);
            close();
          }}
        >
          Apply expression
        </Button>
      </DialogContent>
    </Dialog>
  );
}
