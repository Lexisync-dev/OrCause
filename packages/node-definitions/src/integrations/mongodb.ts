import { defineCredential, defineNode } from "@workflow/sdk";
import { integrationDefinition } from "../core/integration-definition";
import { invalid, isExpression, validCredentialId } from "../core/validation";

import { mongodbPlan, mongoOperations, mongoOptions } from "./mongodb-plan";

const when = { key: "operation", values: ["find", "findOne"] };
export const mongodbNode = defineNode({
  type: "mongodb",
  name: "MongoDB",
  version: 1,
  database: "mongodb",
  ports: ["out"],
  credentials: [
    defineCredential({
      type: "mongodb",
      kind: "mongodb",
      name: "MongoDB",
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
      default: "find",
      options: mongoOperations,
    },
    {
      key: "collection",
      label: "Collection",
      type: "string",
      default: "",
      required: true,
    },
    {
      key: "projection",
      label: "Projection",
      type: "string",
      default: "{}",
      when,
      help: "Include fields with 1 or exclude with 0.",
    },
    {
      key: "sort",
      label: "Sort",
      type: "string",
      default: "{}",
      when,
      help: "1 ascending, -1 descending. Ties use _id.",
    },
    { key: "offset", label: "Offset", type: "integer", default: "0", when },
    {
      key: "limit",
      label: "Document limit",
      type: "integer",
      default: "50",
      help: "1–500 documents per page or batch. Count covers all matches.",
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
      label: "Document JSON",
      type: "string",
      default: "{}",
      expressionMode: "valueMode",
      multiline: true,
    },
  ],
});
export const mongodbDefinition = integrationDefinition(mongodbNode, {
  category: "integrations",
  color: "#13aa52",
  hint: "Read and write documents in an approved MongoDB database.",
  validate(config) {
    if (!validCredentialId(config.credentialId))
      invalid("Choose a MongoDB connection.");
    if (
      config.valueMode === "mapping" &&
      ["insertMany", "aggregate"].includes(config.operation)
    )
      invalid("Choose fixed JSON or an expression for arrays.");
    if (isExpression(config)) {
      mongoOptions(config);
      return;
    }
    let value: import("@workflow/types").Json;
    try {
      value = JSON.parse(config.value);
    } catch {
      invalid("Enter valid MongoDB JSON.");
    }
    mongodbPlan(config, value);
  },
});
