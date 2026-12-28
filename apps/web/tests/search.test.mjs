import { expect, test } from "bun:test";
import {
  destination,
  matches,
  parseSearch,
  starters,
} from "../components/layout/search";
import { templates } from "../features/templates/catalog";

test("scopes and keyboard commands normalize without losing node keys", () => {
  expect(parseSearch(" NODE: first:2 ")).toEqual({
    scope: "node",
    term: "first:2",
    commands: false,
  });
  expect(parseSearch("> save").commands).toBe(true);
  expect(matches("Focus canvas", "fcs cv")).toBe(true);
  expect(matches("Save", "vsa")).toBe(false);
  expect(destination({ kind: "node", id: "x&y", owner: "w", version: 3 })).toBe(
    "/builder?workflow=w&node=x%26y&version=3",
  );
  expect(starters("").map((s) => s.label)).toEqual(
    templates.map((t) => t.create().name),
  );
});
