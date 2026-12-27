import { fieldToken, validateMappingSource } from "@workflow/expressions";
export type DataType =
  "string" | "number" | "boolean" | "object" | "array" | "null";
export type Field = {
  path: string;
  key: string;
  type: DataType;
  depth: number;
};
export function dataType(value: unknown): DataType {
  if (value === null) return "null";
  return Array.isArray(value) ? "array" : (typeof value as DataType);
}
// Only keep paths and types in the index. Never invoke getters or retain values.
export function inferFields(value: unknown, root = "$json", limit = 300) {
  const fields: Field[] = [];
  const seen = new WeakSet<object>();
  let remaining = 1000;
  function visit(input: unknown, path: string, depth: number) {
    if (!input || typeof input !== "object" || depth >= 12 || seen.has(input))
      return;
    seen.add(input);
    for (const key of Object.keys(input)) {
      if (fields.length >= limit || remaining-- <= 0) break;
      const descriptor = Object.getOwnPropertyDescriptor(input, key);
      const token = fieldToken(key, Array.isArray(input));
      if (!token || !descriptor || !("value" in descriptor)) continue;
      const child = descriptor.value;
      if (
        child !== null &&
        !["object", "number", "string", "boolean"].includes(typeof child)
      )
        continue;
      const source = path + token;
      try {
        validateMappingSource(source);
      } catch {
        continue;
      }
      fields.push({ key, path: source, type: dataType(child), depth });
      visit(child, source, depth + 1);
    }
    seen.delete(input);
  }
  visit(value, root, 0);
  return fields;
}
const normalized = (key: string) => key.toLowerCase().replace(/[-_ ]/g, "");
export function matchField(
  fields: readonly Field[],
  name: string,
  type?: DataType,
) {
  const candidates = fields.filter(
    (f) => normalized(f.key) === normalized(name) && (!type || f.type === type),
  );
  const exact = candidates.filter((f) => f.key === name);
  const best = exact.length ? exact : candidates;
  return best.length === 1 ? best[0] : undefined;
}
export const transforms = [
  "copy",
  "trim",
  "upper",
  "lower",
  "length",
  "number",
  "string",
  "boolean",
] as const;
export type Transform = (typeof transforms)[number];
export function compatible(type: DataType, transform: Transform) {
  if (transform === "copy") return true;
  if (transform === "length") return type === "string" || type === "array";
  if (transform === "string")
    return ["boolean", "number", "string"].includes(type);
  if (transform === "number" || transform === "boolean")
    return type === transform || type === "string";
  return type === "string";
}
