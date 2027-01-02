import { toast } from "@workflow/ui";
import { useEffect, useState } from "react";

export const firstView = {
  search: "",
  sort: "recent",
  collection: "all",
  group: "all",
  status: "all",
  trigger: "all",
};
type View = typeof firstView;
type Named = View & { name: string };
export function viewOf(raw: Partial<View> | null): View {
  function pick(key: keyof View, options: string[]) {
    const v = raw?.[key];
    return v && options.includes(v) ? v : firstView[key];
  }
  return {
    search: typeof raw?.search === "string" ? raw.search.slice(0, 120) : "",
    group: pick("group", ["all", "recent", "favorites"]),
    collection:
      typeof raw?.collection === "string" &&
      /^(folder|tag):.{1,60}$/.test(raw.collection)
        ? raw.collection
        : "all",
    status: pick("status", ["draft", "published", "active"]),
    trigger: pick("trigger", [
      "manual",
      "schedule",
      "errorTrigger",
      "driveTrigger",
      "gmailTrigger",
      "sheetsTrigger",
      "notionTrigger",
      "slackTrigger",
      "githubTrigger",
      "redisTrigger",
      "rabbitmqTrigger",
      "kafkaTrigger",
      "telegramTrigger",
      "s3Trigger",
      "mongodbTrigger",
      "mysqlTrigger",
      "postgresTrigger",
      "webhook",
    ]),
    sort: pick("sort", ["name", "oldest"]),
  };
}
const key = "workflow:library:views";
export function useLibraryViews() {
  const [view, set] = useState(firstView);
  const [saved, list] = useState<Named[]>([]);
  const [ready, loaded] = useState(false);
  useEffect(() => {
    try {
      const data = JSON.parse(localStorage.getItem(key) ?? "{}");
      set(viewOf(data?.view));
      if (Array.isArray(data?.saved))
        list(
          data.saved
            .slice(0, 20)
            .filter((s: Named) => typeof s?.name === "string")
            .map((s: Named) => ({ ...viewOf(s), name: s.name })),
        );
    } catch {
    } finally {
      loaded(true);
    }
  }, []);
  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(key, JSON.stringify({ view, saved }));
    } catch {
      toast.warning("Library views are temporary in this browser.");
    }
  }, [ready, view, saved]);
  function save(name: string) {
    if (!name.trim()) return;
    list(
      [
        { ...view, name: name.trim() },
        ...saved.filter((s) => s.name !== name.trim()),
      ].slice(0, 20),
    );
  }
  return {
    view,
    saved,
    save,
    forget: (name: string) => list(saved.filter((s) => s.name !== name)),
    update: (patch: Partial<View>) => set((v) => ({ ...v, ...patch })),
  };
}
export function folderPaths(names: string[]) {
  return [
    ...new Set(
      names.flatMap((name) =>
        name.split("/").map((_, i, parts) => parts.slice(0, i + 1).join("/")),
      ),
    ),
  ]
    .filter(Boolean)
    .sort();
}
