import { expect, test } from "bun:test";
import { opensCommands } from "../components/layout/command-shortcut";
import { defaults, parsePreferences } from "../lib/stores/preferences";

test("malformed preferences cannot enable autosave or an unsupported shortcut", () => {
  expect(parsePreferences("broken")).toEqual(defaults);
  expect(
    parsePreferences(
      '{"delay":0,"automatic":"yes","zone":"none","shortcut":"s"}',
    ),
  ).toEqual(defaults);
  expect(opensCommands({ key: "J", ctrlKey: true }, "j")).toBe(true);
  expect(opensCommands({ key: "K", ctrlKey: true }, "j")).toBe(false);
});
test("portability and cleanup only touch explicit preference data", async () => {
  const { clearGroup, preferenceFile, readFile } = await import(
    "../features/settings/data"
  );
  const written = preferenceFile(
    { ...defaults, liveUpdates: false, unrelated: "private" },
    "dark",
  );
  expect(written).not.toContain("private");
  expect(readFile(written)).toEqual({
    theme: "dark",
    preferences: { ...defaults, liveUpdates: false },
  });
  expect(() => readFile("{}")).toThrow();
  expect(() => readFile(written.replace("1600", "-100"))).toThrow();
  const cleared = [];
  clearGroup("searches", { removeItem: (key) => cleared.push(key) });
  expect(cleared).toEqual(["workflow:command:recent"]);
});
