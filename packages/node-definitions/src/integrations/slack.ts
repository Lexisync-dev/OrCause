import { defineCredential, defineNode } from "@workflow/sdk";
import { integrationDefinition } from "../core/integration-definition";
import { valueMode } from "../core/node-property";
import { invalid, isExpression, validCredentialId } from "../core/validation";
export const slackNode = defineNode({
  type: "slackSend",
  version: 1,
  name: "Slack Send Message",
  ports: ["out"],
  http: "authenticated",
  credentials: [
    defineCredential({
      type: "slack.bot",
      name: "Slack bot",
      version: 1,
      kind: "slackBot",
      oauthAction: "slackSend",
    }),
  ],
  properties: [
    {
      key: "credentialId",
      label: "Slack bot",
      type: "string",
      default: "",
      required: true,
    },
    {
      key: "channel",
      label: "Channel ID",
      type: "string",
      default: "",
      required: true,
    },
    { ...valueMode, key: "valueMode", type: "select", default: "fixed" },
    {
      key: "value",
      label: "Message",
      type: "string",
      default: "",
      required: true,
      multiline: true,
      expressionMode: "valueMode",
    },
  ],
});
export function validateSlackText(text: unknown): asserts text is string {
  if (typeof text !== "string" || !text.trim() || text.length > 4000)
    invalid("Enter a Slack message of 1–4000 characters.");
}
export function validateSlackDraft(config: Record<string, string>) {
  if (config.credentialId && !validCredentialId(config.credentialId))
    invalid("Choose a Slack bot credential.");
  if (config.channel && !/^[CG][A-Z0-9]{7,24}$/.test(config.channel))
    invalid("Choose a Slack channel or enter its ID.");
}
export const slackDefinition = integrationDefinition(slackNode, {
  category: "integrations",
  color: "#611f69",
  hint: "Publishes one plain text message to a Slack channel. Invite the bot before running.",
  validate(config) {
    validateSlackDraft(config);
    if (!isExpression(config)) validateSlackText(config.value);
  },
});
