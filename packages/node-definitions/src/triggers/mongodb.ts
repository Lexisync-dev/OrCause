import type { NodeDefinition } from "../core/node-definition";
import {
  checkJson,
  invalid,
  object,
  validCredentialId,
} from "../core/validation";

export function mongoChangeFilter(config: Record<string, string>) {
  let value: unknown;
  try {
    value = JSON.parse(config.filter);
  } catch {
    invalid("Enter a JSON equality filter.");
  }
  if (!object(value) || Object.keys(value).length > 20)
    invalid("Use up to 20 equality filters.");
  checkJson(value);
  const filter: Record<string, string | boolean | number> = {};
  for (const [key, v] of Object.entries(value)) {
    const parts = key.split(".");
    if (
      parts.length > 6 ||
      parts.some(
        (k) =>
          !/^[a-zA-Z_][a-zA-Z0-9_-]{0,62}$/.test(k) ||
          Object.hasOwn(Object.prototype, k) ||
          k === "prototype",
      ) ||
      (typeof v !== "string" && typeof v !== "boolean" && typeof v !== "number")
    )
      invalid("Use dotted field names and scalar filter values.");
    if (config.event === "delete" && key !== "_id")
      invalid("Deletes expose only the document key. Filter by _id.");
    filter[key === "_id" ? "documentKey._id" : `fullDocument.${key}`] = v;
  }
  return filter;
}
export function validateMongodbTrigger(
  c: Record<string, string>,
  draft = false,
) {
  if ((!draft || c.credentialId) && !validCredentialId(c.credentialId))
    invalid("Choose a MongoDB connection.");
  if (
    (!draft || c.collection) &&
    !/^[a-zA-Z_][a-zA-Z0-9_-]{0,62}$/.test(c.collection)
  )
    invalid("Choose a MongoDB collection.");
  if (!["insert", "update", "replace", "delete"].includes(c.event))
    invalid("Choose a change event.");
  mongoChangeFilter(c);
}
export const mongodbTriggerDefinition: NodeDefinition = {
  type: "mongodbTrigger",
  category: "triggers",
  name: "MongoDB Trigger",
  version: 1,
  color: "#13aa52",
  ports: ["out"],
  properties: [
    { key: "credentialId", label: "Connection" },
    { key: "collection", label: "Collection" },
    {
      key: "event",
      label: "Event",
      options: {
        insert: "Document inserted",
        update: "Document updated",
        replace: "Document replaced",
        delete: "Document deleted",
      },
    },
    {
      key: "filter",
      label: "Equality filter",
      control: "json",
      help: 'Use {} for all matching events or {"paid":true}. Deletes support only _id.',
    },
  ],
  defaults: { credentialId: "", collection: "", event: "insert", filter: "{}" },
  hint: "Watch new changes on a replica set. Use $json.body.data.documentKey for deletes.",
  validate: validateMongodbTrigger,
};
