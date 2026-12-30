import type { NodeDefinition } from "../core/node-definition";
import { invalid } from "../core/validation";
export const slackEvents = {
  app_mention: "App mention",
  message: "Channel message",
  reaction_added: "Reaction added",
  reaction_removed: "Reaction removed",
  channel_created: "Channel created",
};
export const slackTriggerDefinition: NodeDefinition = {
  type: "slackTrigger",
  name: "Slack Trigger",
  category: "triggers",
  version: 1,
  color: "#7653bf",
  ports: ["out"],
  defaults: { event: "app_mention", channel: "" },
  properties: [
    { key: "event", label: "Event", options: slackEvents },
    {
      key: "channel",
      label: "Channel ID (optional)",
      help: "Leave empty to receive all matching channels visible to the Slack app.",
    },
  ],
  hint: "Receives signed Slack Events API callbacks. Bot messages and message edits are ignored.",
  validate({ event, channel }) {
    if (!Object.hasOwn(slackEvents, event)) invalid("Choose a Slack event.");
    if (channel && !/^[CG][A-Z0-9]{7,20}$/.test(channel))
      invalid("Use a Slack channel ID such as C01234567.");
  },
};
