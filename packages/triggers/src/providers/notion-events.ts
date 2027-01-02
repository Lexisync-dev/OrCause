import { createHash } from "node:crypto";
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
