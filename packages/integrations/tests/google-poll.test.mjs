import { expect, test } from "bun:test";
import { pollGoogle } from "../src";

function poll(provider, event, cursor, result, params = {}) {
  return pollGoogle(
    provider,
    { event, ...params },
    cursor,
    "synthetic-token",
    new AbortController().signal,
    async () => Response.json(result),
  );
}
test("Drive only advances the checkpoint for complete, valid pages", async () => {
  const file = {
    id: "item",
    name: "example",
    version: "3",
    createdTime: "2026-01-01",
    modifiedTime: "2026-01-02",
  };
  const page = await poll("drive", "file.modified", "123", {
    nextPageToken: "124",
    changes: [
      { removed: true },
      { file },
      { file: { ...file, trashed: true } },
    ],
  });
  expect(page.hasMore).toBe(true);
  expect(page.events.map((e) => e.id)).toEqual(["item:3"]);
  await expect(
    poll("drive", "file.modified", "123", { changes: [] }),
  ).rejects.toThrow();
});
