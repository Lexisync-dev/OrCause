import { unlink, writeFile } from "node:fs/promises";
import { TriggerError } from "../event";
import { parseNotion, validToken } from "./notion-events";
export async function captureNotionToken(raw: Buffer) {
  const remaining =
    Date.parse(process.env.NOTION_WEBHOOK_SETUP_UNTIL ?? "") - Date.now();
  if (
    process.env.NOTION_WEBHOOK_VERIFICATION_TOKEN ||
    !(remaining > 0 && remaining <= 600000)
  )
    throw new TriggerError(404, "Notion setup disabled.");
  const input = parseNotion(raw);
  if (Object.keys(input).length !== 1 || !validToken(input.verification_token))
    throw new TriggerError(400, "Expected a Notion verification request.");
  const path = "/tmp/orcause-notion-verification";
  try {
    await writeFile(path, input.verification_token, {
      flag: "wx",
      mode: 0o600,
    });
  } catch {
    throw new TriggerError(409, "Notion verification unavailable.");
  }
  setTimeout(() => void unlink(path).catch(() => {}), remaining).unref();
}
