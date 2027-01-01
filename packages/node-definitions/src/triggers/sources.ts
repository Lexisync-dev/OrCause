import type { NodeDefinition } from "../core/node-definition";
import { invalid, validCredentialId } from "../core/validation";

export const sourceTriggers = {
  rabbitmqTrigger: {
    provider: "rabbitmq",
    name: "RabbitMQ",
    color: "#7182cf",
    label: "Queue",
    events: { message: "Queue message" },
    hint: "Consumes existing and new JSON messages. Use a dedicated queue with unique message IDs.",
  },
  kafkaTrigger: {
    provider: "kafka",
    name: "Kafka",
    color: "#7182cf",
    label: "Topic",
    events: { record: "Topic record" },
    hint: "Consume new keyed JSON records from one approved topic.",
  },
  telegramTrigger: {
    provider: "telegram",
    name: "Telegram",
    color: "#269bdb",
    label: "Chat ID",
    events: { message: "Incoming message" },
    hint: "Use a dedicated polling bot. Other chats and updates are acknowledged without starting runs.",
  },
  s3Trigger: {
    provider: "s3",
    name: "Amazon S3",
    color: "#7182cf",
    label: "SQS queue name",
    events: { created: "Object created", removed: "Object removed" },
    hint: "Consume direct S3 notifications on a dedicated queue for this event and prefix.",
  },
  redisTrigger: {
    provider: "redis",
    name: "Redis",
    color: "#dc382d",
    label: "Stream or channel",
    events: { entry: "Stream entry", message: "Pub/Sub message" },
    hint: "Streams resume from the last entry. Pub/Sub is live only and may lose messages during disconnections.",
  },
} as const;
export type SourceKind = keyof typeof sourceTriggers;
export type SourceProvider = (typeof sourceTriggers)[SourceKind]["provider"];
export function isSourceKind(kind: string): kind is SourceKind {
  return Object.hasOwn(sourceTriggers, kind);
}
export function isSourceProvider(kind: string): kind is SourceProvider {
  return Object.values(sourceTriggers).some((x) => x.provider === kind);
}
export function validateSource(
  kind: SourceKind,
  c: Record<string, string>,
  draft = false,
) {
  if (
    kind === "telegramTrigger" &&
    (!draft || c.key) &&
    !/^-[1-9][0-9]{0,15}$|^[1-9][0-9]{0,15}$/.test(c.key)
  )
    invalid("Enter a numeric chat ID.");
  const spec = sourceTriggers[kind];
  if ((!draft || c.credentialId) && !validCredentialId(c.credentialId))
    invalid("Choose a connection.");
  if (!Object.hasOwn(spec.events, c.event))
    invalid("Choose a supported event.");
  if ((!draft || c.key) && !/^[a-zA-Z0-9_:./-]{1,256}$/.test(c.key))
    invalid("Enter a source name without spaces or patterns.");
}
function definition(type: SourceKind): NodeDefinition {
  const spec = sourceTriggers[type];
  return {
    type,
    category: "triggers",
    name: spec.name + " Trigger",
    version: 1,
    color: spec.color,
    ports: ["out"],
    properties: [
      { key: "credentialId", label: "Connection" },
      { key: "event", label: "Event", options: spec.events },
      { key: "key", label: spec.label },
    ],
    defaults: { credentialId: "", event: Object.keys(spec.events)[0], key: "" },
    hint: spec.hint,
    validate: (c) => validateSource(type, c),
  };
}
export const sourceDefinitions = Object.fromEntries(
  Object.keys(sourceTriggers).map((kind) => [
    kind,
    definition(kind as SourceKind),
  ]),
) as Record<SourceKind, NodeDefinition>;
