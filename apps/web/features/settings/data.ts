import {
  type Preferences,
  parsePreferences,
} from "../../lib/stores/preferences";
export const localGroups = {
  searches: ["workflow:command:recent"],
  templates: ["workflow:templates:recent", "workflow:templates:favorites"],
  views: [
    "workflow:library:views",
    "workflow:execution-views:v1",
    "workflow:library:view",
  ],
};
export function clearGroup(
  group: keyof typeof localGroups,
  storage: Pick<Storage, "removeItem">,
) {
  for (const key of localGroups[group]) storage.removeItem(key);
}
export function preferenceFile(prefs: Preferences, theme: string | undefined) {
  return JSON.stringify(
    {
      format: "workflow-preferences/v1",
      theme: theme === "dark" || theme === "light" ? theme : "system",
      preferences: parsePreferences(JSON.stringify(prefs)),
    },
    null,
    2,
  );
}
export function readFile(text: string) {
  const raw = JSON.parse(text);
  if (
    raw?.format !== "workflow-preferences/v1" ||
    !["dark", "light", "system"].includes(raw.theme) ||
    !raw.preferences ||
    typeof raw.preferences !== "object" ||
    Array.isArray(raw.preferences)
  )
    throw Error("Invalid preferences");
  const preferences = parsePreferences(JSON.stringify(raw.preferences));
  for (const [key, value] of Object.entries(preferences))
    if (raw.preferences[key] !== value) throw Error("Invalid preference");
  return { preferences, theme: raw.theme as string };
}
