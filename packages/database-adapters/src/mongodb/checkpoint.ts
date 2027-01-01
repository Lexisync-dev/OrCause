import { createHash } from "node:crypto";
import { BSON } from "mongodb";
import { MongoHistoryLost } from "./connection";
import { changeData } from "./event";
import { readStream, type WatchSource } from "./stream";
import { mongodbTarget } from "./target";

export function checkpoint(source: string, token: unknown) {
  if (!token || typeof token !== "object") throw new MongoHistoryLost();
  const cursor = JSON.stringify({
    v: 1,
    source,
    data: Buffer.from(BSON.serialize(token)).toString("base64"),
  });
  if (cursor.length > 2048) throw new MongoHistoryLost();
  return cursor;
}
export function resume(source: string, cursor: string) {
  try {
    const { v, source: origin, data } = JSON.parse(cursor);
    if (
      cursor.length > 2048 ||
      v !== 1 ||
      source !== origin ||
      typeof data !== "string"
    )
      throw Error();
    const token = BSON.deserialize(Buffer.from(data, "base64"), {
      promoteValues: false,
    });
    if (typeof token._data !== "string" || !token._data) throw Error();
    return token;
  } catch {
    throw new MongoHistoryLost();
  }
}
export async function mongodbChanges(
  secret: string,
  source: WatchSource,
  cursor: string | null,
  signal: AbortSignal,
) {
  const { host, port, database } = mongodbTarget(secret);
  const origin = createHash("sha256")
    .update(JSON.stringify([host, port, database, source.collection]))
    .digest("hex");
  const binding = createHash("sha256")
    .update(
      JSON.stringify([
        origin,
        source.event,
        Object.entries(source.filter).sort(([a], [b]) =>
          a < b ? -1 : a > b ? 1 : 0,
        ),
      ]),
    )
    .digest("hex");
  const after = cursor === null ? null : resume(binding, cursor);
  const page = await readStream(secret, source, after, signal, changeData);
  return {
    origin,
    changes: page.rows,
    cursor: checkpoint(binding, page.token),
    hasMore: page.more,
  };
}
