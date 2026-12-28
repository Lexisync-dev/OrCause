import { expect, test } from "bun:test";
import { findTemplates } from "../features/templates/market";
import { savedIds } from "../lib/stores/useSavedIds";

test("template search combines scopes, categories, multiword terms and local recency", () => {
  const shared = [
    {
      id: "shared",
      category: "Ops",
      name: "Ticket",
      credentials: 1,
      kinds: ["httpRequest"],
    },
  ];
  expect(
    findTemplates(shared, "ticket http", "Workspace", "Ops", [], []),
  ).toEqual(shared);
  expect(
    findTemplates(shared, "", "Favorites", "Finance", ["shared"], []),
  ).toHaveLength(0);
  expect(
    findTemplates(
      shared,
      "",
      "Recently used",
      "",
      [],
      ["shared", "project-cost"],
    ).map((t) => t.id),
  ).toEqual(["shared", "project-cost"]);
  expect(savedIds('[1,"a","a","b","c"]', 2)).toEqual(["a", "b"]);
});
