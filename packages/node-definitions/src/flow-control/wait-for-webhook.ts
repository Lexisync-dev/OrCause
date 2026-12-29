import type { NodeDefinition } from "../core/node-definition";
import { invalid, validCredentialId } from "../core/validation";
import { waitUntil } from "./wait";

export function validateCallback(
  config: Record<string, string>,
  draft = false,
) {
  if (
    (!draft || config.credentialId) &&
    !validCredentialId(config.credentialId)
  )
    invalid("Choose a webhook secret.");
  if (!["fail", "route"].includes(config.onTimeout))
    invalid("Choose how to handle a timeout.");
  if (!draft) waitUntil({ ...config, mode: "duration" }, new Date(0));
}

export const waitForWebhookDefinition: NodeDefinition = {
  type: "waitForWebhook",
  category: "flow-control",
  version: 1,
  name: "Wait for Webhook",
  color: "#007e70",
  ports: ["out"],
  resolvePorts: ({ onTimeout }) =>
    onTimeout === "route"
      ? [
          { id: "out", label: "Received", color: "var(--success)" },
          { id: "timeout", label: "Timeout", color: "var(--warning)" },
        ]
      : [{ id: "out", label: "Received" }],
  defaults: {
    credentialId: "",
    amount: "15",
    unit: "minutes",
    onTimeout: "fail",
  },
  properties: [
    {
      key: "credentialId",
      control: "webhookCredential",
      label: "Webhook secret",
    },
    { key: "amount", control: "integer", label: "Timeout" },
    {
      key: "unit",
      label: "Unit",
      options: {
        seconds: "Seconds",
        minutes: "Minutes",
        hours: "Hours",
        days: "Days",
      },
    },
    {
      key: "onTimeout",
      label: "On timeout",
      options: { fail: "Fail workflow", route: "Use timeout output" },
    },
  ],
  hint: "Run to get a one-time POST URL. Send a JSON object with X-Webhook-Secret. Use $json.body for the reply and $json.input for the original data.",
  validate: validateCallback,
};
