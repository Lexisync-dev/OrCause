import type { TemplateEntry } from "@workflow/contracts";
import { isConnector } from "@workflow/node-definitions";
import { templates } from "./catalog";
export const builtIns = templates.map((t) => {
  const draft = t.create();
  return {
    ...t,
    name: draft.name,
    nodes: draft.nodes.length,
    credentials: draft.nodes.filter(
      (n) =>
        n.data.kind === "redisTrigger" ||
        n.data.kind === "rabbitmqTrigger" ||
        n.data.kind === "kafkaTrigger" ||
        n.data.kind === "telegramTrigger" ||
        n.data.kind === "s3Trigger" ||
        n.data.kind === "mongodbTrigger" ||
        n.data.kind === "mysqlTrigger" ||
        n.data.kind === "postgresTrigger" ||
        isConnector(n.data.kind) ||
        n.data.kind === "redis" ||
        n.data.kind === "mongodb" ||
        n.data.kind === "mysql" ||
        n.data.kind === "postgres" ||
        n.data.kind === "github" ||
        n.data.kind === "slackSend",
    ).length,
    kinds: [...new Set(draft.nodes.map((n) => n.data.kind))],
  };
});
export function findTemplates(
  shared: TemplateEntry[],
  text: string,
  collection: string,
  category: string,
  favorites: string[],
  recent: string[],
) {
  const words = text.toLowerCase().trim().split(/\s+/);
  const all: (TemplateEntry | (typeof builtIns)[number])[] = [
    ...builtIns,
    ...shared,
  ];
  const entries = all.filter((t) => {
    if (collection === "Favorites" && !favorites.includes(t.id)) return false;
    if (collection === "Recently used" && !recent.includes(t.id)) return false;
    if (collection === "Built-in" && !("create" in t)) return false;
    if (collection === "Workspace" && "create" in t) return false;
    if (category && t.category !== category) return false;
    const index = [
      t.name,
      t.category,
      ...t.kinds,
      "description" in t ? t.description : "",
      t.credentials ? "credentials" : "",
    ]
      .join(" ")
      .toLowerCase();
    return words.every((word) => index.includes(word));
  });
  return collection === "Recently used"
    ? entries.sort((a, b) => recent.indexOf(a.id) - recent.indexOf(b.id))
    : entries;
}
