import { defineCredential, defineNode } from "@workflow/sdk";
import { integrationDefinition } from "../core/integration-definition";
import { invalid, isExpression, validCredentialId } from "../core/validation";

import { redisExamples, redisOperations, redisPlan } from "./redis-plan";
export const redisNode = defineNode({
  type: "redis",
  name: "Redis",
  version: 1,
  database: "redis",
  ports: ["out"],
  credentials: [
    defineCredential({
      type: "redis",
      kind: "redis",
      name: "Redis",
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
      default: "get",
      options: redisOperations,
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
      label: "Arguments",
      type: "string",
      default: JSON.stringify(redisExamples.get),
      expressionMode: "valueMode",
      multiline: true,
    },
  ],
});
export const redisDefinition = integrationDefinition(redisNode, {
  category: "integrations",
  color: "#dc382d",
  hint: "Operate on namespaced keys in an approved Redis instance.",
  validate(config) {
    if (!validCredentialId(config.credentialId))
      invalid("Choose a Redis connection.");
    if (isExpression(config)) return;
    let input: unknown;
    try {
      input = JSON.parse(config.value);
    } catch {
      invalid("Enter Redis arguments as JSON.");
    }
    redisPlan(config, input);
  },
});
