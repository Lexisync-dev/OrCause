import {
  resourceKinds,
  type SearchMatch,
  type SearchRequest,
} from "@workflow/contracts";
import { starterIndex } from "../../lib/template-index";
export function parseSearch(
  text: string,
): SearchRequest & { commands: boolean } {
  const value = text.trim();
  const commands = value.startsWith(">");
  const scope = resourceKinds.find((k) =>
    value.toLowerCase().startsWith(`${k}:`),
  );
  return {
    scope: scope ?? "all",
    commands,
    term: value.slice(scope ? scope.length + 1 : commands ? 1 : 0).trim(),
  };
}
export function matches(label: string, term: string) {
  let start = 0;
  const text = label.toLowerCase();
  for (const c of term.toLowerCase()) {
    const next = text.indexOf(c, start);
    if (next < 0) return false;
    start = next + 1;
  }
  return true;
}
export function starters(term: string): SearchMatch[] {
  return starterIndex
    .filter((t) => matches(t.name, term) || matches(t.category, term))
    .map((t) => ({
      id: t.id,
      label: t.name,
      hint: t.category,
      kind: "template",
      owner: null,
      version: null,
    }));
}
export function destination(match: SearchMatch) {
  const { id, kind, owner, version } = match;
  switch (kind) {
    case "node":
      return `/builder?${new URLSearchParams({ workflow: owner ?? "", node: id, version: String(version) })}`;
    case "run":
      return `/executions?run=${id}&owner=${owner}`;
    case "workflow":
      return `/builder?workflow=${id}`;
    case "credential":
      return `/credentials?id=${id}`;
    case "template":
      return `/templates?id=${id}`;
  }
}
