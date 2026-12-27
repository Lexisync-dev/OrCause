import {
  evaluateMapping,
  type Field,
  inferFields,
  inferItemFields,
  type MappingRow,
  matchField,
  readMapping,
} from "@workflow/data-mapping";
import { type PreviewData, previewContext } from "@workflow/expression-editor";
import { ExpressionError, evaluateExpression } from "@workflow/expressions";
import { object } from "@workflow/node-definitions";

export function targetFields(config: Record<string, string>) {
  if (config.valueMode === "mapping" || config.valueMode === "expression")
    return [];
  try {
    const value = JSON.parse(config.value);
    if (!object(value)) return [];
    return inferFields(value, "$json", 32).filter(
      (f) =>
        f.type !== "object" && /^\$json(\.[a-zA-Z_$][\w$]*)+$/.test(f.path),
    );
  } catch {
    return [];
  }
}

export function suggestRows(fields: Field[], targets: Field[]): MappingRow[] {
  fields = fields.filter((f) => !f.missing && (f.types?.length ?? 1) === 1);
  const result: MappingRow[] = [];
  if (!targets.length)
    return fields
      .filter(
        (f) =>
          f.depth === 0 &&
          f.path !== "$json" &&
          /^[a-zA-Z_$][\w$-]*$/.test(f.key),
      )
      .slice(0, 32)
      .map((f) => ({ target: f.key, source: f.path, transform: "copy" }));
  for (const target of targets) {
    const match = matchField(
      fields,
      target.key,
      target.type === "null" ? undefined : target.type,
    );
    if (match)
      result.push({
        target: target.path.slice(6),
        source: match.path,
        transform: "copy",
      });
  }
  return result;
}

export function discover(
  id: string,
  data: PreviewData,
  each: string,
  upstream: string[],
  offset = 0,
) {
  let count = 0;
  const fields: Field[] = [];
  const arrays: string[] = [];
  const add = (value: unknown, path: string) => {
    const nested = inferFields(value, path);
    if (Array.isArray(value)) arrays.push(path);
    for (const f of nested) if (f.type === "array") arrays.push(f.path);
    if (!each || path !== "$json") fields.push(...nested);
  };
  try {
    const ctx = previewContext(id, data.source, data.override);
    try {
      add(ctx.json, "$json");
    } catch {
      /* A skipped node can still have upstream data. */
    }
    for (const node of upstream) {
      const value = ctx.node?.(node);
      if (value !== undefined) add(value, `$node["${node}"].json`);
    }
    if (each) {
      const values = evaluateExpression(`{{ ${each} }}`, ctx);
      if (Array.isArray(values) && values.length) {
        count = values.length;
        fields.unshift(...inferItemFields(values, offset));
      }
    }
  } catch {
    /* Manual paths remain available when samples are incomplete. */
  }
  return { fields, arrays, count };
}

export function previewMapping(
  source: string,
  id: string,
  data: PreviewData,
  ancestors: string[],
) {
  try {
    readMapping(source, ancestors);
  } catch (e) {
    return {
      invalid: true,
      error: e instanceof Error ? e.message : "Invalid mapping",
    };
  }
  try {
    const ctx = previewContext(id, data.source, data.override);
    const value = evaluateMapping(source, ctx);
    const text = JSON.stringify(value, null, 2);
    return { text: text.length > 8192 ? `${text.slice(0, 8192)}…` : text };
  } catch (e) {
    return {
      error:
        e instanceof ExpressionError ? e.message : "Check the sample JSON.",
    };
  }
}
