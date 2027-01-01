import { createHash } from "node:crypto";
import { BSON, type Document } from "mongodb";
import { encode } from "./encode";

export function changeData(change: Document) {
  const { operationType, ns, documentKey, fullDocument, updateDescription } =
    change;
  if (
    !["insert", "update", "replace", "delete"].includes(operationType) ||
    !documentKey ||
    !Object.hasOwn(documentKey, "_id") ||
    typeof ns?.coll !== "string" ||
    typeof ns.db !== "string" ||
    !change._id
  )
    throw Error("Invalid change event.");
  const body = encode({
    database: ns.db,
    collection: ns.coll,
    operationType,
    documentKey,
    fullDocument: operationType === "delete" ? null : (fullDocument ?? null),
    ...(operationType === "update"
      ? { updateDescription: updateDescription ?? null }
      : {}),
  });
  if (Buffer.byteLength(JSON.stringify(body)) > 60000)
    throw Error("Change exceeds event limit.");
  return {
    identity: createHash("sha256")
      .update(BSON.serialize(change._id))
      .digest("hex"),
    body,
  };
}
