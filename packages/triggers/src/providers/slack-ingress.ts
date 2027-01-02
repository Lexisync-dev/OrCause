import type { DataSource } from "typeorm";
import type { SignedDelivery } from "./contracts";
import { fanOut } from "./fan-out";
import { slackEnvelope, slackEvent, slackSource } from "./slack-events";

export async function receiveSlack(db: DataSource, delivery: SignedDelivery) {
  const input = slackEnvelope(delivery);
  if (typeof input === "string") return { challenge: input };
  const event = slackEvent(input);
  const sourceId = slackSource();
  if (!event || !sourceId) return { accepted: 0, duplicates: 0 };
  return fanOut(
    db,
    "slack",
    sourceId,
    event,
    (config) => !config.channel || config.channel === event.body.channel,
  );
}
