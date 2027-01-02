import { record } from "../core/json";
import { type Page, pageToken, type Read } from "./poll";

const base = "https://gmail.googleapis.com/gmail/v1/users/me";
function historyId(value: unknown) {
  if (typeof value !== "string" || !/^\d{1,30}$/.test(value))
    throw Error("Invalid Gmail history ID.");
  return value;
}
export async function gmailChanges(
  cursor: string | null,
  read: Read,
): Promise<Page> {
  if (cursor === null) {
    const profile = await read(base + "/profile?fields=historyId");
    return {
      events: [],
      cursor: JSON.stringify({ start: historyId(profile.historyId) }),
    };
  }
  const state = record(JSON.parse(cursor));
  const start = historyId(state.start);
  const params = new URLSearchParams({
    startHistoryId: start,
    historyTypes: "messageAdded",
    labelId: "INBOX",
    maxResults: "50",
    fields:
      "historyId,nextPageToken,history(messagesAdded(message(id,threadId,labelIds)))",
  });
  if (state.next) params.set("pageToken", pageToken(state.next));
  const data = await read(base + "/history?" + params);
  const history = data.history ?? [];
  if (!Array.isArray(history)) throw Error("Invalid Gmail history.");
  const messages = new Map<string, Page["events"][number]>();
  for (const entry of history) {
    const additions = record(entry).messagesAdded ?? [];
    if (!Array.isArray(additions)) throw Error("Invalid Gmail changes.");
    for (const item of additions) {
      const { id, threadId, labelIds } = record(record(item).message);
      if (
        typeof id !== "string" ||
        typeof threadId !== "string" ||
        !/^\w{1,100}$/.test(id) ||
        !/^\w{1,100}$/.test(threadId)
      )
        throw Error("Invalid Gmail message.");
      if (
        Array.isArray(labelIds) &&
        (!labelIds.includes("INBOX") ||
          labelIds.includes("DRAFT") ||
          labelIds.includes("SENT"))
      )
        continue;
      messages.set(id, {
        id,
        type: "message.received",
        body: { messageId: id, threadId },
      });
    }
  }
  const offset = state.offset ?? 0;
  if (
    typeof offset !== "number" ||
    !Number.isSafeInteger(offset) ||
    offset < 0 ||
    offset > messages.size
  )
    throw Error("Invalid Gmail page offset.");
  const events = [...messages.values()].slice(offset, offset + 50);
  if (offset + 50 < messages.size)
    return {
      events,
      cursor: JSON.stringify({ ...state, offset: offset + 50 }),
      hasMore: true,
    };
  return {
    events,
    hasMore: !!data.nextPageToken,
    cursor: JSON.stringify(
      data.nextPageToken
        ? { start, next: pageToken(data.nextPageToken) }
        : { start: historyId(data.historyId) },
    ),
  };
}
