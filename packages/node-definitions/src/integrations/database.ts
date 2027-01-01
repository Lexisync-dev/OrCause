import { defineCredential, defineNode } from "@workflow/sdk";
import { integrationDefinition } from "../core/integration-definition";
import { invalid, isExpression, validCredentialId } from "../core/validation";
import {
  mysqlParameterCount,
  mysqlPlan,
  postgresPlan,
  validateRelation,
} from "./database-plan";

const structured = {
  key: "operation",
  values: ["select", "insert", "update", "upsert", "delete"],
};
const select = { key: "operation", values: ["select"] };
function databaseNode<T extends "mysql" | "postgres">(type: T) {
  const mysql = type === "mysql";
  const name = mysql ? "MySQL" : "PostgreSQL";
  return defineNode({
    type,
    name,
    version: 1,
    database: type,
    ports: ["out"],
    credentials: [
      defineCredential({
        type,
        name,
        kind: type,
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
        label: mysql ? "Database" : "Schema",
        type: "string",
        default: mysql ? "" : "public",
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
      ...(mysql
        ? ([
            {
              key: "offset",
              type: "integer",
              label: "Offset",
              default: "0",
              help: "Skip up to 1000000 rows. Sort by a unique key for stable pages.",
              when: select,
            },
          ] as const)
        : []),
      {
        key: "conflict",
        ...(mysql && {
          help: "Columns excluded from updates. Any unique index can trigger the update.",
        }),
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
        options: {
          fixed: "Fixed",
          expression: "Expression",
          mapping: "Mapping",
        },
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
}
export const postgresNode = databaseNode("postgres");
export const mysqlNode = databaseNode("mysql");
function databaseDefinition(node: typeof mysqlNode | typeof postgresNode) {
  const mysql = node.type === "mysql";
  const plan = mysql ? mysqlPlan : postgresPlan;
  return integrationDefinition(node, {
    category: "integrations",
    color: mysql ? "#0089a8" : "#336791",
    hint: `Query an approved ${node.name} database. Writes affect live data.`,
    validate(config) {
      if (!validCredentialId(config.credentialId))
        invalid(`Choose a ${node.name} connection.`);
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
        plan(config, data);
      } else if (
        config.operation === "select" ||
        config.operation === "query"
      ) {
        plan(
          config,
          config.operation === "query"
            ? mysql
              ? Array(
                  mysqlParameterCount(config.sql.trim().replace(/;$/, "")),
                ).fill(null)
              : []
            : {},
        );
      } else validateRelation(config, mysql);
    },
  });
}
export const postgresDefinition = databaseDefinition(postgresNode);
export const mysqlDefinition = databaseDefinition(mysqlNode);
