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
test("Gmail only emits inbox IDs and resumes batched history records", async () => {
  const page = {
    historyId: "42",
    history: [
      {
        messagesAdded: Array.from({ length: 53 }, (_, i) => ({
          message: {
            id: String(i),
            threadId: "1",
            labelIds: [i === 0 ? "SENT" : "INBOX"],
            snippet: "private",
          },
        })),
      },
    ],
  };
  const first = await poll("gmail", "message.received", '{"start":"1"}', page);
  expect(first.events.length).toBe(50);
  expect(first.events[0].body).toEqual({ messageId: "1", threadId: "1" });
  const last = await poll("gmail", "message.received", first.cursor, page);
  expect(last.events.length).toBe(2);
  expect(last.hasMore).toBe(false);
  expect(JSON.parse(last.cursor)).toEqual({ start: "42" });
});
