import type { NodeDefinition } from "../core/node-definition";
import { invalid } from "../core/validation";
import { waitUntil } from "./wait";

export const humanApprovalDefinition: NodeDefinition = {
  type: "humanApproval",
  category: "flow-control",
  version: 1,
  name: "Human Approval",
  color: "#3976b7",
  ports: ["approved", "rejected", "timeout"],
  resolvePorts: () => [
    { id: "approved", label: "Approved", color: "var(--success)" },
    { id: "rejected", label: "Rejected", color: "var(--destructive)" },
    { id: "timeout", label: "Timed out", color: "var(--warning)" },
  ],
  defaults: { prompt: "Approve this request?", amount: "24", unit: "hours" },
  properties: [
    {
      key: "prompt",
      label: "Review question",
      multiline: true,
      help: "Describe what the reviewer is authorizing.",
    },
    { key: "amount", label: "Review deadline", control: "integer" },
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
  ],
  hint: "Pause the run for a decision in Execution results or History. Connect each outcome to its own next step.",
  validate(config) {
    if (!config.prompt.trim() || config.prompt.length > 500)
      invalid("Enter a review question of up to 500 characters.");
    waitUntil({ ...config, mode: "duration" }, new Date(0));
  },
};
