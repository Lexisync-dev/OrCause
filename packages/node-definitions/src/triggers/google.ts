import type { NodeDefinition } from "../core/node-definition";
import { invalid, validCredentialId } from "../core/validation";
export const googlePollers = {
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
  return {
    type: kind,
    name: label + " Trigger",
    category: "triggers",
    version: 1,
    color: "#4285f4",
    ports: ["out"],
    defaults: { credentialId: "", event: Object.keys(events)[0] },
    properties: [
      { key: "credentialId", label: label + " account" },
      { key: "event", label: "Event", options: events },
    ],
    hint: "Starts watching after the first successful poll. Existing items do not start runs.",
    validate(c) {
      if (!validCredentialId(c.credentialId) || !Object.hasOwn(events, c.event))
        invalid("Choose an account and a supported event.");
    },
  };
}
