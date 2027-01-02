import type { GooglePoller } from "@workflow/node-definitions";
import type { Json } from "@workflow/sdk";
import { providerJson, record, type Transport } from "../core/json";
import { driveChanges } from "./drive-changes";
import { gmailChanges } from "./gmail-changes";
import { sheetChanges } from "./sheet-changes";
export interface Page {
  cursor: string;
  hasMore?: boolean;
  events: { id: string; type: string; body: Record<string, Json> }[];
}
export type Read = (url: string) => Promise<Record<string, unknown>>;
export function pageToken(value: unknown) {
  if (typeof value !== "string" || !value || value.length > 2048)
    throw Error("Invalid Google checkpoint.");
  return value;
}
export async function pollGoogle(
  provider: GooglePoller,
  config: Readonly<Record<string, string>>,
  cursor: string | null,
  token: string,
  signal: AbortSignal,
  transport: Transport = fetch,
): Promise<Page> {
  const read: Read = async (url) => {
    const response = await transport(url, {
      method: "GET",
      redirect: "error",
      credentials: "omit",
      headers: { Authorization: `Bearer ${token}` },
      signal,
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw Error("Google polling failed.");
    }
    return record(await providerJson(response, token));
  };
  switch (provider) {
    case "gmail":
      return gmailChanges(cursor, read);
    case "sheets":
      return sheetChanges(config, cursor, read);
    case "drive":
      return driveChanges(config.event, cursor, read);
  }
}
