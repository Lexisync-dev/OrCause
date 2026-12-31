import { defineCredential, defineNode } from "@workflow/sdk";
import { integrationDefinition } from "../core/integration-definition";
import { invalid, isExpression, validCredentialId } from "../core/validation";
import { postgresPlan, validateRelation } from "./postgres-plan";

const structured = {
  key: "operation",
  values: ["select", "insert", "update", "upsert", "delete"],
};
const select = { key: "operation", values: ["select"] };
export const postgresNode = defineNode({
  type: "postgres",
  name: "PostgreSQL",
  version: 1,
  database: "postgres",
  ports: ["out"],
  credentials: [
    defineCredential({
      type: "postgres",
      name: "PostgreSQL",
      kind: "postgres",
      version: 1,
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
      default: "select",
      options: {
        select: "Select rows",
        insert: "Insert row",
        update: "Update rows",
        upsert: "Upsert row",
        delete: "Delete rows",
        query: "SQL query (read only)",
      },
    },
    {
      key: "schema",
      label: "Schema",
      type: "string",
      default: "public",
      when: structured,
      required: true,
    },
    {
      key: "table",
      label: "Table",
      type: "string",
      default: "",
      when: structured,
      required: true,
    },
    {
      key: "columns",
      label: "Columns",
      type: "string",
      default: "",
      when: select,
      help: "Comma-separated names. Leave blank for all columns.",
    },
    {
      key: "orderBy",
      label: "Sort column",
      type: "string",
      default: "",
      when: select,
    },
    {
      key: "direction",
      label: "Direction",
      type: "select",
      options: { asc: "Ascending", desc: "Descending" },
      default: "asc",
      when: select,
    },
    {
      key: "conflict",
      label: "Unique key columns",
      type: "string",
      default: "id",
      when: { key: "operation", values: ["upsert"] },
      required: true,
    },
    {
      key: "sql",
      label: "SQL",
      type: "string",
      default: "SELECT 1 AS result",
      multiline: true,
      when: { key: "operation", values: ["query"] },
      required: true,
    },
    {
      key: "limit",
      label: "Row limit",
      type: "integer",
      default: "50",
      help: "1–500. A write affecting more rows rolls back.",
    },
    {
      key: "valueMode",
      label: "Parameter mode",
      type: "select",
      default: "fixed",
      options: { fixed: "Fixed", expression: "Expression", mapping: "Mapping" },
    },
    {
      key: "value",
      label: "Parameters",
      type: "string",
      default: "{}",
      expressionMode: "valueMode",
      multiline: true,
    },
  ],
});
export const postgresDefinition = integrationDefinition(postgresNode, {
  category: "integrations",
  color: "#336791",
  hint: "Query an approved PostgreSQL database. Writes affect live data.",
  validate(config) {
    if (!validCredentialId(config.credentialId))
      invalid("Choose a PostgreSQL connection.");
    const dynamic = isExpression(config);
    if (config.operation === "query" && config.valueMode === "mapping")
      invalid("Use a fixed or expression parameter array for SQL.");
    if (!dynamic) {
      let data: unknown;
      try {
        data = JSON.parse(config.value);
      } catch {
        invalid("Enter JSON parameters.");
      }
      postgresPlan(config, data);
    } else if (config.operation === "select" || config.operation === "query") {
      postgresPlan(config, config.operation === "query" ? [] : {});
    } else validateRelation(config);
  },
});
