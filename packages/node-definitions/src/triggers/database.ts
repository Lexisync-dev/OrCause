import type { NodeDefinition } from "../core/node-definition";
import { invalid, validCredentialId } from "../core/validation";

function validateDatabaseTrigger(
  c: Record<string, string>,
  draft: boolean,
  provider: string,
) {
  if ((!draft || c.credentialId) && !validCredentialId(c.credentialId))
    invalid(`Choose a ${provider} connection.`);
  if (
    !["insert", "change"].includes(c.event) ||
    !["latest", "existing"].includes(c.start)
  )
    invalid("Choose a valid event and starting point.");
  if (
    !/^\d+$/.test(c.interval) ||
    Number(c.interval) < 10 ||
    Number(c.interval) > 86400
  )
    invalid("Poll every 10–86400 seconds.");
  for (const key of [
    c.schema,
    c.table,
    c.key,
    ...(c.event === "change" ? [c.timestamp] : []),
  ]) {
    if (draft && !key) continue;
    if (
      !/^[a-zA-Z_][a-zA-Z0-9_]{0,62}$/.test(key) ||
      Object.hasOwn(Object.prototype, key) ||
      key === "prototype"
    )
      invalid(`Enter simple ${provider} identifiers up to 63 characters.`);
  }
  if (c.event === "change" && c.key && c.key === c.timestamp)
    invalid("Use distinct timestamp and key columns.");
}
export const validatePostgresTrigger = (
  config: Record<string, string>,
  draft = false,
) => validateDatabaseTrigger(config, draft, "PostgreSQL");
export const validateMysqlTrigger = (
  config: Record<string, string>,
  draft = false,
) => validateDatabaseTrigger(config, draft, "MySQL");
function databaseTrigger(mysql: boolean): NodeDefinition {
  return {
    type: mysql ? "mysqlTrigger" : "postgresTrigger",
    category: "triggers",
    name: mysql ? "MySQL Trigger" : "PostgreSQL Trigger",
    version: 1,
    color: mysql ? "#0089a8" : "#336791",
    ports: ["out"],
    properties: [
      { key: "credentialId", label: "Connection" },
      { key: "schema", label: mysql ? "Database" : "Schema" },
      { key: "table", label: "Table" },
      {
        key: "event",
        label: "Event",
        options: { insert: "New rows", change: "New or updated rows" },
      },
      { key: "key", label: "Integer primary key" },
      {
        key: "timestamp",
        label: mysql ? "Updated at (UTC)" : "Updated at (timestamptz)",
        when: { key: "event", values: ["change"] },
      },
      {
        key: "start",
        label: "Start with",
        options: {
          latest: "Changes after first poll",
          existing: "Include existing rows",
        },
      },
      { key: "interval", label: "Poll interval (seconds)", control: "integer" },
    ],
    defaults: {
      credentialId: "",
      schema: mysql ? "" : "public",
      table: "",
      event: "insert",
      key: "id",
      timestamp: "updated_at",
      start: "latest",
      interval: "60",
    },
    hint: "Publish and activate to poll. Access row fields with $json.body.data.row.",
    validate: mysql ? validateMysqlTrigger : validatePostgresTrigger,
  };
}
export const postgresTriggerDefinition = databaseTrigger(false);
export const mysqlTriggerDefinition = databaseTrigger(true);
