import { record } from "../core/json";
import { type Page, pageToken, type Read } from "./poll";

const base = "https://www.googleapis.com/drive/v3/changes";
export async function driveChanges(
  event: string,
  cursor: string | null,
  read: Read,
): Promise<Page> {
  if (cursor === null)
    return {
      cursor: pageToken((await read(base + "/startPageToken")).startPageToken),
      events: [],
    };
  const params = new URLSearchParams({
    pageToken: cursor,
    pageSize: "50",
    spaces: "drive",
    fields:
      "nextPageToken,newStartPageToken,changes(removed,file(id,name,version,createdTime,modifiedTime,trashed))",
  });
  const data = await read(base + "?" + params);
  const events: Page["events"] = [];
  if (!Array.isArray(data.changes)) throw Error("Missing Drive changes.");
  for (const raw of data.changes) {
    const change = record(raw);
    if (change.removed) continue;
    const { id, name, version, createdTime, modifiedTime, trashed } = record(
      change.file,
    );
    if (trashed) continue;
    if (
      typeof id !== "string" ||
      typeof version !== "string" ||
      typeof name !== "string" ||
      typeof createdTime !== "string" ||
      typeof modifiedTime !== "string"
    )
      throw Error("Invalid Drive change.");
    const type =
      createdTime === modifiedTime ? "file.created" : "file.modified";
    if (type === event)
      events.push({
        id: `${id}:${version}`,
        type,
        body: { id, name, version, createdTime, modifiedTime },
      });
  }
  return {
    events,
    cursor: pageToken(data.nextPageToken ?? data.newStartPageToken),
    hasMore: !!data.nextPageToken,
  };
}
