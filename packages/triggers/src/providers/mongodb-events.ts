import { createHash } from "node:crypto";
import { type PollPage, validateEvent } from "./contracts";

interface Batch {
  origin: string;
  changes: { identity: string; body: unknown }[];
  cursor: string;
  hasMore: boolean;
}
// updateLookup can return a newer document on redelivery. Identity depends
// only on the physical namespace and the server's immutable change token.
export function mongodbEvents(type: string, batch: Batch): PollPage {
  const events = batch.changes.map(({ identity, body }) => {
    if (!identity || !batch.origin) throw Error("Missing change identity.");
    const id = createHash("sha256")
      .update(JSON.stringify([batch.origin, identity]))
      .digest("hex");
    const event = validateEvent({ id, type, body });
    if (event.body.operationType !== type)
      throw Error("Unexpected change type.");
    return event;
  });
  return { events, cursor: batch.cursor, hasMore: batch.hasMore };
}
