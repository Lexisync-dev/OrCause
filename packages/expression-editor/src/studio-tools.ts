import {
  editingReference,
  functions,
  signatures,
  validateMappingSource,
} from "@workflow/expressions";
import { object } from "@workflow/node-definitions";
import { previewExpression } from "./expression-preview";
export const snippets = [
  ...Object.entries(functions).map(([key, detail]) => ({
    key,
    detail,
    title: signatures[key as keyof typeof functions],
    insert: `{{ ${key}($json) }}`,
  })),
  {
    key: "fallback",
    title: "value ?? default",
    detail: "Use a JSON scalar for a missing or null field",
    insert: '{{ $json.name ?? "Guest" }}',
  },
  {
    key: "input",
    title: "$json",
    detail: "Read the current input",
    insert: "{{ $json }}",
  },
  {
    key: "execution",
    title: "$execution.id",
    detail: "Read this execution ID",
    insert: "{{ $execution.id }}",
  },
];
export function signatureAt(text: string, caret: number) {
  const prefix = editingReference(text, caret)?.prefix;
  if (!prefix) return;
  for (const [name, signature] of Object.entries(signatures))
    if (prefix.startsWith(`${name}(`)) return signature;
}
export function expandSnippet(key: string, selection: string) {
  const snippet = snippets.find((s) => s.key === key);
  if (!snippet) return "";
  const selected = selection.trim();
  const path =
    selected.startsWith("{{") && selected.endsWith("}}")
      ? selected.slice(2, -2).trim()
      : selected;
  try {
    validateMappingSource(path);
  } catch {
    return snippet.insert;
  }
  if (key === "fallback") return `{{ ${path} ?? "Guest" }}`;
  if (Object.hasOwn(functions, key)) return `{{ ${key}(${path}) }}`;
  return snippet.insert;
}

export function compareSamples(
  samples: string,
  source: string,
  id: string,
  ancestors: string[],
) {
  if (samples.length > 32768)
    return { error: "Use up to 32,768 characters of sample JSON." };
  try {
    const parsed: unknown = JSON.parse(samples);
    if (
      !Array.isArray(parsed) ||
      !parsed.length ||
      parsed.length > 10 ||
      !parsed.every(object)
    )
      return { error: "Enter an array of 1–10 JSON objects." };
    return {
      results: parsed.map((item) =>
        previewExpression(source, id, ancestors, JSON.stringify(item)),
      ),
    };
  } catch {
    return { error: "Enter a valid JSON array." };
  }
}
