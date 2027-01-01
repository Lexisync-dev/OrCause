"use client";
import {
  autocompletion,
  closeBrackets,
  closeBracketsKeymap,
  completionKeymap,
} from "@codemirror/autocomplete";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { javascript } from "@codemirror/lang-javascript";
import { MySQL, PostgreSQL, sql } from "@codemirror/lang-sql";
import {
  bracketMatching,
  HighlightStyle,
  syntaxHighlighting,
} from "@codemirror/language";
import { setDiagnostics } from "@codemirror/lint";
import { Transaction } from "@codemirror/state";
import {
  EditorView,
  highlightActiveLine,
  keymap,
  lineNumbers,
} from "@codemirror/view";
import { tags } from "@lezer/highlight";
import { maxCodeBytes } from "@workflow/node-definitions";
import { Button } from "@workflow/ui";
import { useLayoutEffect, useMemo, useRef } from "react";
import { firstCodeIssue } from "./code-diagnostics";

const highlight = HighlightStyle.define([
  { tag: tags.keyword, color: "light-dark(#7437b7, #c6a0ff)" },
  { tag: [tags.string, tags.regexp], color: "light-dark(#0f694c, #7cdbad)" },
  {
    tag: [tags.number, tags.bool, tags.null],
    color: "light-dark(#9c4b00, #ffb46e)",
  },
  { tag: tags.variableName, color: "light-dark(#215ca1,#96bcff)" },
  { tag: tags.comment, color: "var(--muted-foreground)", fontStyle: "italic" },
]);
const theme = EditorView.theme({
  "&": {
    fontSize: "13px",
    background: "var(--background)",
    color: "var(--foreground)",
  },
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": {
    fontFamily: "var(--font-data)",
    lineHeight: "1.7",
    overflow: "auto",
    maxHeight: "min(42dvh,28rem)",
    minHeight: "9rem",
  },
  ".cm-content": { padding: "10px 0", caretColor: "var(--foreground)" },
  ".cm-line": { padding: "0 10px" },
  ".cm-gutters": {
    background: "transparent",
    borderRight: "1px solid var(--border-subtle)",
    color: "var(--muted-foreground)",
  },
  ".cm-lineNumbers .cm-gutterElement": {
    minWidth: "2.4em",
    paddingRight: "8px",
  },
  "&.cm-focused .cm-activeLine": { background: "var(--muted)" },
  ".cm-activeLine": { background: "transparent" },
  ".cm-tooltip": {
    background: "var(--popover)",
    color: "var(--foreground)",
    border: "1px solid var(--border)",
  },
  ".cm-tooltip-autocomplete ul li[aria-selected]": {
    background: "var(--muted)",
    color: "var(--foreground)",
  },
});
function variables(mode: string) {
  if (mode === "mysql") return [{ label: "?", detail: "Bound parameter" }];
  if (mode === "mysql" || mode === "postgres")
    return [1, 2, 3].map((n) => ({
      label: `$${n}`,
      detail: `Query parameter ${n}`,
    }));
  if (mode === "all") return [{ label: "$items", detail: "All item values" }];
  if (mode === "each")
    return [
      { label: "$json", detail: "Current item" },
      { label: "$index", detail: "Source index" },
    ];
  return [{ label: "$json", detail: "Input value" }];
}
type Props = {
  id: string;
  mode: string;
  value: string;
  change: (source: string) => void;
};
export default function CodeEditor({ id, mode, value, change }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const editor = useRef<EditorView | null>(null);
  const live = useRef({ value, change });
  useLayoutEffect(() => {
    live.current = { value, change };
  }, [value, change]);
  useLayoutEffect(() => {
    if (!root.current) return;
    const view = new EditorView({
      parent: root.current,
      doc: live.current.value,
      extensions: [
        mode === "mysql" || mode === "postgres"
          ? sql({ dialect: mode === "mysql" ? MySQL : PostgreSQL })
          : javascript(),
        lineNumbers(),
        highlightActiveLine(),
        bracketMatching(),
        closeBrackets(),
        history(),
        syntaxHighlighting(highlight),
        theme,
        EditorView.lineWrapping,
        EditorView.contentAttributes.of({
          id,
          "aria-label":
            mode === "mysql" || mode === "postgres"
              ? mode === "mysql"
                ? "MySQL query"
                : "PostgreSQL query"
              : "JavaScript",
          "aria-multiline": "true",
          spellcheck: "false",
        }),
        mode === "mysql" || mode === "postgres"
          ? autocompletion()
          : autocompletion({
              override: [
                (context) => {
                  const token = context.matchBefore(/\$\w*/);
                  return token || context.explicit
                    ? {
                        from: token?.from ?? context.pos,
                        options: variables(mode).map((v) => ({
                          ...v,
                          type: "variable",
                        })),
                      }
                    : null;
                },
              ],
            }),
        keymap.of([
          ...completionKeymap,
          ...closeBracketsKeymap,
          ...historyKeymap,
          ...defaultKeymap,
        ]),
        EditorView.updateListener.of((update) => {
          if (
            !update.docChanged ||
            update.transactions.some((t) => t.annotation(Transaction.remote))
          )
            return;
          live.current.change(update.state.doc.toString());
        }),
      ],
    });
    editor.current = view;
    return () => {
      editor.current = null;
      view.destroy();
    };
  }, [id, mode]);
  useLayoutEffect(() => {
    const view = editor.current;
    if (view && view.state.doc.toString() !== value)
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: value },
        annotations: [
          Transaction.remote.of(true),
          Transaction.addToHistory.of(false),
        ],
      });
  }, [value]);
  const issue = useMemo(
    () =>
      mode === "mysql" || mode === "postgres" ? null : firstCodeIssue(value),
    [value, mode],
  );
  // biome-ignore lint/correctness/useExhaustiveDependencies: A new view on mode or node change needs its own diagnostics.
  useLayoutEffect(() => {
    const view = editor.current;
    if (view) view.dispatch(setDiagnostics(view.state, issue ? [issue] : []));
  }, [issue, mode, id]);
  const size =
    mode === "mysql" || mode === "postgres"
      ? value.length
      : new TextEncoder().encode(value).length;
  const maximum = mode === "mysql" || mode === "postgres" ? 8192 : maxCodeBytes;
  return (
    <div className="min-w-0 rounded-md border border-border bg-background focus-within:border-ring">
      <div ref={root} className="overflow-hidden rounded-t-md" />
      <div className="flex flex-wrap items-center gap-1 border-t border-border-subtle px-2 py-1 text-xs text-muted-foreground">
        {variables(mode).map(({ label, detail }) => (
          <Button
            key={label}
            type="button"
            size="xs"
            variant="ghost"
            title={detail}
            aria-label={`Insert ${label}`}
            className="font-mono text-xs text-foreground"
            onClick={() => {
              const view = editor.current;
              if (!view) return;
              view.dispatch(view.state.replaceSelection(label));
              view.focus();
            }}
          >
            {label}
          </Button>
        ))}
        <span
          className="ml-auto pr-1 tabular-nums"
          title={
            mode === "mysql" || mode === "postgres"
              ? "Maximum 8192 characters"
              : "Maximum 16 KiB"
          }
          data-invalid={size > maximum}
          style={{
            color: size > maximum ? "var(--destructive)" : undefined,
          }}
        >
          {size} {mode === "mysql" || mode === "postgres" ? "chars" : "B"}
        </span>
      </div>
      <div
        aria-live="polite"
        className="border-t border-border-subtle px-3 py-2 text-xs text-muted-foreground"
      >
        {issue ? (
          <button
            type="button"
            className="text-left text-destructive underline-offset-2 hover:underline"
            onClick={() => {
              const view = editor.current;
              if (!view) return;
              view.dispatch({
                selection: { anchor: issue.from, head: issue.to },
                scrollIntoView: true,
              });
              view.focus();
            }}
          >
            {issue.message}
          </button>
        ) : mode === "mysql" || mode === "postgres" ? (
          "One SELECT. Bind values below. Ctrl+Space for SQL completions."
        ) : mode === "each" ? (
          "Return one JSON value per item. $index keeps the original position."
        ) : mode === "all" ? (
          "Return an array of values to create a new collection."
        ) : (
          "Return a JSON value. Test to see the result."
        )}
      </div>
    </div>
  );
}
