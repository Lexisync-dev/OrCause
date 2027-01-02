import type { NodeDefinition } from "../core/node-definition";
import { invalid, validCredentialId } from "../core/validation";
import { sheetsRange } from "../integrations/sheets";
export function watchRange(config: Readonly<Record<string, string>>) {
  const limits = sheetsRange(config.spreadsheetId, config.sheet, config.range);
  if (limits.height > 50) invalid("Watch a range of up to 50 rows.");
  return limits;
}
export const googlePollers = {
  sheets: {
    kind: "sheetsTrigger",
    label: "Google Sheets",
    events: { "row.created": "New row", "row.updated": "Row updated" },
  },
  gmail: {
    kind: "gmailTrigger",
    label: "Gmail",
    events: { "message.received": "New inbox message" },
  },
  drive: {
    kind: "driveTrigger",
    label: "Google Drive",
    events: {
      "file.created": "File created",
      "file.modified": "File modified",
    },
  },
} as const;
export type GooglePoller = keyof typeof googlePollers;
export function isGooglePoller(id: string): id is GooglePoller {
  return Object.hasOwn(googlePollers, id);
}
export function googlePollerFor(kind: string) {
  return (Object.keys(googlePollers) as GooglePoller[]).find(
    (id) => googlePollers[id].kind === kind,
  );
}
export function googleTrigger(id: GooglePoller): NodeDefinition {
  const { kind, label, events } = googlePollers[id];
  const defaults: Record<string, string> =
    id === "sheets"
      ? { spreadsheetId: "", sheet: "Sheet1", range: "A2:D51" }
      : {};
  return {
    type: kind,
    name: label + " Trigger",
    category: "triggers",
    version: 1,
    color: "#4285f4",
    ports: ["out"],
    defaults: { ...defaults, credentialId: "", event: Object.keys(events)[0] },
    properties: [
      { key: "credentialId", label: label + " account" },
      { key: "event", label: "Event", options: events },
      ...(id === "sheets"
        ? [
            { key: "spreadsheetId", label: "Spreadsheet ID" },
            { key: "sheet", label: "Sheet name" },
            {
              key: "range",
              label: "A1 range",
              help: "Up to 50 rows. Exclude headers. Sorting may trigger updates.",
            },
          ]
        : []),
    ],
    hint: "Starts watching after the first successful poll. Existing items do not start runs.",
    validate(c) {
      if (id === "sheets") watchRange(c);
      if (!validCredentialId(c.credentialId) || !Object.hasOwn(events, c.event))
        invalid("Choose an account and a supported event.");
    },
  };
}
