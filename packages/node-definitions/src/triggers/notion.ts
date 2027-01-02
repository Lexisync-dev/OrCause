import type { NodeDefinition } from "../core/node-definition";
import { invalid } from "../core/validation";
export const notionEvents = {
  "page.created": "Page created",
  "page.properties_updated": "Properties updated",
  "page.content_updated": "Content updated",
  "page.deleted": "Page deleted",
  "page.undeleted": "Page restored",
};
export function notionId(value: unknown) {
  if (
    typeof value !== "string" ||
    !/^(?:[a-f0-9]{32}|[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12})$/i.test(
      value,
    )
  )
    return null;
  return value.replaceAll("-", "").toLowerCase();
}
export const notionTriggerDefinition: NodeDefinition = {
  type: "notionTrigger",
  name: "Notion Trigger",
  category: "triggers",
  version: 1,
  color: "#666666",
  ports: ["out"],
  defaults: { event: "page.content_updated", pageId: "" },
  properties: [
    { key: "event", label: "Event", options: notionEvents },
    {
      key: "pageId",
      label: "Page ID (optional)",
      help: "Leave blank for all pages in this workspace shared with the integration.",
    },
  ],
  hint: "Receive signed Notion page events. Use a Notion action to read the latest page.",
  validate({ event, pageId }) {
    if (!Object.hasOwn(notionEvents, event))
      invalid("Choose a Notion page event.");
    if (pageId && !notionId(pageId)) invalid("Enter a Notion page ID.");
  },
};
