import { defineCredential, defineNode } from "@workflow/sdk";
import {
  type ConnectorKind,
  connectorKinds,
  isConnector,
  type JsonObject,
} from "@workflow/types";
import { integrationDefinition } from "../core/integration-definition";
import {
  checkJson,
  invalid,
  isExpression,
  object,
  validCredentialId,
} from "../core/validation";

export { type ConnectorKind, connectorKinds, isConnector };

interface Spec {
  name: string;
  color: string;
  hint: string;
  operations: Record<
    string,
    { label: string; example: JsonObject; optional?: string[] }
  >;
}
export const connectors: Record<ConnectorKind, Spec> = {
  kafka: {
    name: "Kafka",
    color: "#8764cb",
    hint: "Publish keyed JSON or inspect partition offsets. Confirm the topic on your approved cluster.",
    operations: {
      offsets: { label: "Inspect offsets", example: { topic: "orders" } },
      publish: {
        label: "Publish record",
        example: { topic: "orders", key: "order-42", message: { orderId: 42 } },
      },
    },
  },
  s3: {
    name: "Amazon S3",
    color: "#17816c",
    hint: "Use full object keys inside the approved prefix. Text objects up to 48 KB.",
    operations: {
      list: {
        label: "List objects",
        example: { prefix: "orders/", limit: 20, token: "" },
        optional: ["prefix", "limit", "token"],
      },
      head: { label: "Object metadata", example: { key: "orders/42.txt" } },
      get: { label: "Read text", example: { key: "orders/42.txt" } },
      put: {
        label: "Write text",
        example: { key: "orders/42.txt", text: "Received" },
      },
    },
  },
  discord: {
    name: "Discord",
    color: "#5865f2",
    hint: "Choose an approved channel ID. Messages are sent without mentions.",
    operations: {
      channel: {
        label: "Get channel",
        example: { channel: "123456789012345678" },
      },
      messages: {
        label: "List recent messages",
        example: { channel: "123456789012345678", limit: 10 },
        optional: ["limit"],
      },
      send: {
        label: "Send message",
        example: { channel: "123456789012345678", text: "Order fulfilled" },
      },
    },
  },
  notion: {
    name: "Notion",
    color: "#8b80dc",
    hint: "Choose an approved page ID shared with your Notion integration.",
    operations: {
      page: {
        label: "Get page",
        example: { page: "11111111-1111-4111-8111-111111111111" },
      },
      blocks: {
        label: "List page blocks",
        example: {
          page: "11111111-1111-4111-8111-111111111111",
          limit: 10,
          cursor: "",
        },
        optional: ["cursor", "limit"],
      },
      append: {
        label: "Append paragraph",
        example: {
          page: "11111111-1111-4111-8111-111111111111",
          text: "Order fulfilled",
        },
      },
    },
  },
  telegram: {
    name: "Telegram",
    color: "#269bdb",
    hint: "Use numeric chat IDs from the approved profile. Sends use plain text.",
    operations: {
      me: { label: "Get bot", example: {} },
      chat: { label: "Get chat", example: { chat: "-1001234567890" } },
      send: {
        label: "Send text",
        example: { chat: "-1001234567890", text: "Order fulfilled" },
      },
    },
  },
  rabbitmq: {
    name: "RabbitMQ",
    color: "#f97316",
    hint: "Publish persistent JSON to an existing queue. Use a unique stable messageId per event.",
    operations: {
      inspect: { label: "Inspect queue", example: { queue: "orders" } },
      publish: {
        label: "Publish message",
        example: {
          queue: "orders",
          messageId: "order-42",
          message: { orderId: 42 },
        },
      },
    },
  },
};
export function connectorArgs(kind: ConnectorKind, op: string, value: unknown) {
  const ops = connectors[kind].operations;
  if (!Object.hasOwn(ops, op) || !object(value))
    invalid("Choose an operation and supply a JSON object.");
  const { example, optional = [] } = ops[op];
  checkJson(value);
  if (Object.keys(value).some((k) => !Object.hasOwn(example, k)))
    invalid("Remove extra arguments.");
  for (const [key, ex] of Object.entries(example)) {
    if (!Object.hasOwn(value, key) && optional.includes(key)) continue;
    if (!Object.hasOwn(value, key)) invalid("Missing " + key);
    if (
      typeof ex === "string" &&
      (typeof value[key] !== "string" ||
        (!value[key] && !optional.includes(key)))
    )
      invalid("Expected nonempty " + key);
    if (typeof ex === "number" && !Number.isSafeInteger(value[key]))
      invalid("Expected integer " + key);
  }
  return value;
}
function build(type: ConnectorKind) {
  const { name, hint, color, operations } = connectors[type];
  const op = Object.keys(operations)[0];
  const node = defineNode({
    type,
    name,
    version: 1,
    connector: type,
    ports: ["out"],
    credentials: [
      defineCredential({
        type,
        name,
        version: 1,
        kind: type,
        ...(type === "notion" ? { oauthAction: type } : {}),
      }),
    ],
    properties: [
      {
        key: "credentialId",
        label: "Connection",
        type: "string",
        default: "",
        required: true,
      },
      {
        key: "operation",
        label: "Operation",
        type: "select",
        default: op,
        options: Object.fromEntries(
          Object.entries(operations).map(([k, v]) => [k, v.label]),
        ),
      },
      {
        key: "valueMode",
        label: "Input mode",
        type: "select",
        default: "fixed",
        options: {
          fixed: "Fixed",
          expression: "Expression",
          mapping: "Mapping",
        },
      },
      {
        key: "value",
        type: "string",
        label: "Arguments",
        default: JSON.stringify(operations[op].example),
        expressionMode: "valueMode",
        multiline: true,
        editor: "json",
      },
    ],
  });
  return {
    node,
    definition: integrationDefinition(node, {
      category: "integrations",
      color,
      hint,
      validate(c) {
        if (!validCredentialId(c.credentialId)) invalid("Choose a connection.");
        if (isExpression(c)) return;
        let input: unknown;
        try {
          input = JSON.parse(c.value);
        } catch {
          invalid("Enter valid JSON arguments.");
        }
        connectorArgs(type, c.operation, input);
      },
    }),
  };
}
export const connectorNodes = Object.fromEntries(
  connectorKinds.map((k) => [k, build(k)]),
) as Record<ConnectorKind, ReturnType<typeof build>>;
export const connectorDefinitions = Object.fromEntries(
  connectorKinds.map((k) => [k, connectorNodes[k].definition]),
) as Record<ConnectorKind, ReturnType<typeof build>["definition"]>;
