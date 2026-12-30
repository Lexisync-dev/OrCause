import { javascriptLanguage } from "@codemirror/lang-javascript";
import type { Diagnostic } from "@codemirror/lint";
import { maxCodeBytes } from "@workflow/node-definitions";

// Parser hints only. The isolated runner is authoritative for guest syntax.
export function firstCodeIssue(source: string): Diagnostic | undefined {
  const error = (message: string, from = 0, to = from): Diagnostic => ({
    severity: "error",
    from,
    to,
    message,
  });
  if (!source.trim()) return error("Enter JavaScript to test this node.");
  if (new TextEncoder().encode(source).length > maxCodeBytes)
    return error("Reduce the script to 16 KiB or less.");
  const cursor = javascriptLanguage.parser.parse(source).cursor();
  do {
    if (cursor.type.isError) {
      const { from, to } = cursor;
      const line = source.slice(0, from).split("\n").length;
      return error(
        `Check syntax on line ${line}, column ${from - source.lastIndexOf("\n", from - 1)}.`,
        from,
        to,
      );
    }
  } while (cursor.next());
}
