import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { notionId, object } from "@workflow/node-definitions";
import { TriggerError } from "../event";
export function notionInstallation() {
  const workspace = notionId(process.env.NOTION_WEBHOOK_WORKSPACE_ID);
  const integration = notionId(process.env.NOTION_WEBHOOK_INTEGRATION_ID);
  const subscription = notionId(process.env.NOTION_WEBHOOK_SUBSCRIPTION_ID);
  const token = process.env.NOTION_WEBHOOK_VERIFICATION_TOKEN;
  if (
    !workspace ||
    !integration ||
    !subscription ||
    !token ||
    !validToken(token)
  )
    return null;
  const sourceId = createHash("sha256")
    .update([workspace, integration, subscription].join(":"))
    .digest("hex");
  return { workspace, integration, subscription, token, sourceId };
}
export function validToken(token: unknown): token is string {
  return typeof token === "string" && /^[A-Za-z0-9_-]{32,256}$/.test(token);
}
export function parseNotion(raw: Buffer) {
  if (raw.length > 65536)
    throw new TriggerError(413, "Notion event too large.");
  try {
    const value: unknown = JSON.parse(
      new TextDecoder("utf8", { fatal: true }).decode(raw),
    );
    if (object(value)) return value;
  } catch {}
  throw new TriggerError(400, "Invalid Notion JSON.");
}

export function verifyNotion(raw: Buffer, signature: string) {
  if (raw.length > 65536)
    throw new TriggerError(413, "Notion event too large.");
  const installation = notionInstallation();
  if (!installation) throw new TriggerError(404, "Notion events disabled.");
  const { token, workspace, integration, subscription, sourceId } =
    installation;
  const denied = new TriggerError(401, "Invalid Notion delivery.");
  if (
    !/^sha256=[a-f0-9]{64}$/.test(signature) ||
    !timingSafeEqual(
      createHmac("sha256", token).update(raw).digest(),
      Buffer.from(signature.slice(7), "hex"),
    )
  )
    throw denied;
  const input = parseNotion(raw);
  if (
    notionId(input.workspace_id) !== workspace ||
    notionId(input.integration_id) !== integration ||
    notionId(input.subscription_id) !== subscription
  )
    throw denied;
  return { input, sourceId };
}

import { notionEvents } from "@workflow/node-definitions";
import { validateEvent } from "./contracts";

export function notionEvent(input: ReturnType<typeof parseNotion>) {
  const { type, entity, timestamp } = input;
  if (typeof type !== "string" || !Object.hasOwn(notionEvents, type))
    return null;
  const id = notionId(input.id);
  const pageId =
    object(entity) && entity.type === "page" ? notionId(entity.id) : null;
  if (
    !id ||
    !pageId ||
    typeof timestamp !== "string" ||
    !Number.isFinite(Date.parse(timestamp))
  )
    throw new TriggerError(400, "Invalid Notion page event.");
  return validateEvent({
    id,
    type,
    body: { pageId, timestamp: new Date(timestamp).toISOString() },
  });
}
export function matchesPage(filter: unknown, page: unknown) {
  return filter === "" || filter === undefined || notionId(filter) === page;
}
