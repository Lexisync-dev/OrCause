import { defineCredential, defineNode } from "@workflow/sdk";
import { integrationDefinition } from "../core/integration-definition";
import { valueMode } from "../core/node-property";
import { invalid, isExpression, validCredentialId } from "../core/validation";
export const gmailNode = defineNode({
  type: "gmailSend",
  version: 1,
  name: "Gmail Send Email",
  ports: ["out"],
  http: "authenticated",
  credentials: [
    defineCredential({
      type: "google.gmail",
      name: "Gmail",
      kind: "googleOAuth",
      oauthAction: "gmailSend",
      version: 1,
    }),
  ],
  properties: [
    {
      key: "credentialId",
      label: "Gmail account",
      type: "string",
      default: "",
      required: true,
    },
    {
      key: "to",
      label: "Recipient email",
      type: "string",
      default: "",
      required: true,
    },
    {
      key: "subject",
      label: "Subject",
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
export function mailbox(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length <= 254 &&
    /^[A-Za-z0-9_+%-]+(?:\.[A-Za-z0-9_+%-]+)*@[A-Za-z0-9](?:[a-zA-Z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[a-zA-Z0-9-]*[A-Za-z0-9])?)+$/.test(
      value,
    )
  );
}
export function gmailText(text: unknown): asserts text is string {
  if (typeof text !== "string" || !text.trim() || text.length > 16000)
    invalid("Enter a message of 1–16000 characters.");
}
export function gmailHeaders(to: unknown, subject: unknown) {
  if (!mailbox(to)) invalid("Enter one email address without a display name.");
  if (
    typeof subject !== "string" ||
    !subject.trim() ||
    subject.length > 180 ||
    /[\p{Cc}\p{Cs}\p{Zl}\p{Zp}]/u.test(subject)
  )
    invalid("Enter a single-line subject of 1–180 characters.");
}
export const gmailDefinition = integrationDefinition(gmailNode, {
  category: "integrations",
  color: "#ea4335",
  hint: "Sends one plain text email from the connected account. Use an expression for the message.",
  validate(config) {
    if (!validCredentialId(config.credentialId))
      invalid("Choose a Gmail connection.");
    gmailHeaders(config.to, config.subject);
    if (!isExpression(config)) gmailText(config.value);
  },
});
