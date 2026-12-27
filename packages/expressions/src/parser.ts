export class ExpressionError extends Error {
  readonly name = "ExpressionError";
}

export const functions = {
  upper: "Uppercase text",
  lower: "Lowercase text",
  trim: "Trim surrounding whitespace",
  length: "Count characters or array items",
} as const;
export const signatures = {
  upper: "upper(text) → text",
  lower: "lower(text) → text",
  trim: "trim(text) → text",
  length: "length(text | array) → number",
} satisfies Record<keyof typeof functions, string>;
type Reference = {
  fallback?: string | number | boolean | null;
  transform?: keyof typeof functions;
  root: "json" | "execution" | "node";
  nodeId?: string;
  path: (string | number)[];
};
export type Segment = string | Reference;
const forbidden = new Set(["constructor", "__proto__", "prototype"]);

function parseReference(source: string): Reference {
  let quote = "";
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (quote) {
      if (char === quote) quote = "";
      continue;
    }
    if (char === "'" || char === '"') {
      quote = char;
      continue;
    }
    if (!source.startsWith("??", i)) continue;
    const ref = parseTerm(source.slice(0, i));
    const literal = source.slice(i + 2).trim();
    if (literal.length <= 512) {
      try {
        const fallback: unknown = JSON.parse(literal);
        if (
          fallback === null ||
          typeof fallback === "boolean" ||
          (typeof fallback === "number" && Number.isFinite(fallback)) ||
          (typeof fallback === "string" && !/[\0\uD800-\uDFFF]/u.test(fallback))
        )
          return { ...ref, fallback };
      } catch {
        /* Report a grammar error without including the user's value. */
      }
    }
    throw new ExpressionError(
      "After ?? use a JSON string, finite number, boolean or null (up to 512 characters).",
    );
  }
  return parseTerm(source);
}
function parseTerm(source: string): Reference {
  const call = /^(upper|lower|trim|length)\(([\s\S]*)\)$/.exec(source.trim());
  if (call)
    return {
      ...parsePath(call[2]),
      transform: call[1] as keyof typeof functions,
    };
  return parsePath(source);
}
function parsePath(source: string): Reference {
  let rest = source.trim();
  let reference: Reference;
  const node = /^\$node\[(["'])([a-zA-Z0-9_-]{1,64})\1\]\.json/.exec(rest);
  if (node) {
    reference = { root: "node", nodeId: node[2], path: [] };
    rest = rest.slice(node[0].length);
  } else if (rest.startsWith("$json")) {
    reference = { root: "json", path: [] };
    rest = rest.slice("$json".length);
  } else if (rest === "$execution.id") {
    return { root: "execution", path: ["id"] };
  } else {
    throw new ExpressionError(
      "Start with $json, $execution.id or $node['id'].json.",
    );
  }

  while (rest) {
    const token =
      /^(?:\.([a-zA-Z_$][\w$]*)|\[(0|[1-9]\d{0,8})\]|\['([^'\\\r\n]+)'\]|\["([^"\\\r\n]+)"\])/.exec(
        rest,
      );
    if (!token)
      throw new ExpressionError("Use a field, quoted key or array index.");
    const key = token[1] ?? token[3] ?? token[4] ?? Number(token[2]);
    if (typeof key === "string" && forbidden.has(key))
      throw new ExpressionError("Reserved property name.");
    if (reference.path.length >= 32)
      throw new ExpressionError("Path exceeds 32 steps.");
    reference.path.push(key);
    rest = rest.slice(token[0].length);
  }
  return reference;
}

// Quotes only have meaning inside a reference. Escaped keys remain invalid
// under parseReference's path grammar.
function closingDelimiter(source: string, from: number) {
  let quote = "";
  for (let i = from; i < source.length; i++) {
    const char = source[i];
    if (quote) {
      if (char === "\\") i++;
      else if (char === quote) quote = "";
    } else if (char === "'" || char === '"') quote = char;
    else if (source.startsWith("}}", i)) return i;
  }
  return -1;
}

type Range = { from: number; to: number };
export function parseExpression(
  source: string,
  visit?: (range: Range) => void,
): Segment[] {
  if (source.length > 4096)
    throw new ExpressionError("Use at most 4096 characters.");
  const segments: Segment[] = [];
  let cursor = 0;
  let count = 0;
  while (cursor < source.length) {
    const start = source.indexOf("{{", cursor);
    const stray = source.indexOf("}}", cursor);
    if (stray !== -1 && (start === -1 || stray < start)) {
      visit?.({ from: stray, to: stray + 2 });
      throw new ExpressionError("Unexpected closing braces.");
    }
    if (start === -1) {
      segments.push(source.slice(cursor));
      break;
    }
    const end = closingDelimiter(source, start + 2);
    visit?.({ from: start, to: end < 0 ? source.length : end + 2 });
    if (end < 0) throw new ExpressionError("Close the expression with }}.");
    if (++count > 32) throw new ExpressionError("Use at most 32 references.");
    if (start > cursor) segments.push(source.slice(cursor, start));
    segments.push(parseReference(source.slice(start + 2, end)));
    cursor = end + 2;
  }
  if (!count) throw new ExpressionError("Wrap a reference in {{ and }}.");
  return segments;
}

export function validateExpression(
  source: string,
  ancestors?: readonly string[],
) {
  const { issue } = inspectExpression(source, ancestors);
  if (issue) throw new ExpressionError(issue.message);
}

// Find the reference containing the caret, respecting delimiters inside quoted keys.
export function editingReference(source: string, caret: number) {
  if (source.length > 4096 || caret < 0 || caret > source.length) return;
  let cursor = 0;
  for (let count = 0; count < 32; count++) {
    const start = source.indexOf("{{", cursor);
    if (start === -1 || start + 2 > caret) return;
    const end = closingDelimiter(source, start + 2);
    if (end < 0 || caret <= end)
      return {
        start,
        end: end < 0 ? source.length : end + 2,
        prefix: source.slice(start + 2, caret).trimStart(),
        closed: end >= 0,
      };
    cursor = end + 2;
  }
}

// Keep source offsets in UTF-16 units for CodeMirror. Literal whitespace is data.
export function inspectExpression(
  source: string,
  ancestors?: readonly string[],
) {
  const ranges: Range[] = [];
  let active = { from: 0, to: source.length };
  try {
    const parts = parseExpression(source, (range) => {
      ranges.push(range);
      active = range;
    });
    let index = 0;
    for (const part of parts) {
      if (typeof part === "string") continue;
      active = ranges[index++];
      if (part.nodeId && ancestors && !ancestors.includes(part.nodeId))
        throw new ExpressionError("Reference a connected upstream node.");
    }
    return { ranges };
  } catch (error) {
    if (!(error instanceof ExpressionError)) throw error;
    return { ranges: [], issue: { ...active, message: error.message } };
  }
}
export function formatExpression(source: string) {
  const { ranges, issue } = inspectExpression(source);
  if (issue) throw new ExpressionError(issue.message);
  let formatted = source;
  for (const { from, to } of ranges.reverse()) {
    formatted = `${formatted.slice(0, from)}{{ ${source.slice(from + 2, to - 2).trim()} }}${formatted.slice(to)}`;
  }
  validateExpression(formatted);
  return formatted;
}
