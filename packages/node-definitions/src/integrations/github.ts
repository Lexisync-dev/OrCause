import { defineCredential, defineNode } from "@workflow/sdk";
import { integrationDefinition } from "../core/integration-definition";
import { valueMode } from "../core/node-property";
import { invalid, isExpression, validCredentialId } from "../core/validation";
import { validRepository } from "./github-path";
export const githubOperations = {
  createIssue: "Create issue",
  getIssue: "Get issue",
  listIssues: "List open issues",
  commentIssue: "Comment on issue",
};
const numbered = ["getIssue", "commentIssue"];
const writes = ["createIssue", "commentIssue"];
const titled = ["createIssue"];
const lists = ["listIssues"];
const when = (values: string[]) => ({ key: "operation", values });
export const githubNode = defineNode({
  type: "github",
  version: 1,
  name: "GitHub",
  ports: ["out"],
  http: "authenticated",
  credentials: [
    defineCredential({
      type: "github.pat",
      name: "GitHub personal access token",
      version: 1,
      kind: "githubPat",
    }),
  ],
  properties: [
    {
      key: "credentialId",
      type: "string",
      label: "GitHub account",
      default: "",
      required: true,
    },
    {
      key: "repository",
      type: "string",
      label: "Repository",
      default: "",
      required: true,
    },
    {
      key: "operation",
      type: "select",
      options: githubOperations,
      label: "Operation",
      default: "getIssue",
    },
    {
      key: "number",
      type: "string",
      label: "Number",
      default: "",
      required: true,
      when: when(numbered),
    },
    {
      key: "title",
      type: "string",
      label: "Title",
      default: "",
      required: true,
      when: when(titled),
    },
    {
      key: "page",
      type: "integer",
      label: "Page",
      default: "1",
      when: when(lists),
    },
    {
      ...valueMode,
      type: "select",
      key: "valueMode",
      default: "fixed",
      when: when(writes),
    },
    {
      key: "value",
      type: "string",
      label: "Body",
      default: "",
      expressionMode: "valueMode",
      multiline: true,
      when: when(writes),
    },
  ],
});
export function validateGitHubBody(
  op: string,
  value: unknown,
): asserts value is string {
  if (
    typeof value !== "string" ||
    value.length > 10000 ||
    (op.startsWith("comment") && !value.trim())
  )
    invalid("Enter a valid GitHub body of up to 10,000 characters.");
}
export function validateGitHubDraft(config: Record<string, string>) {
  if (config.credentialId && !validCredentialId(config.credentialId))
    invalid("Choose a GitHub credential.");
}
export const githubDefinition = integrationDefinition(githubNode, {
  color: "#64748b",
  category: "integrations",
  hint: "Use a token scoped to the selected repository. Published runs make real GitHub requests.",
  validate(c) {
    validateGitHubDraft(c);
    if (!validRepository(c.repository))
      invalid("Enter a GitHub repository as owner/name.");
    if (numbered.includes(c.operation) && !/^[1-9]\d{0,9}$/.test(c.number))
      invalid("Enter a positive number.");
    if (
      lists.includes(c.operation) &&
      !(Number(c.page) >= 1 && Number(c.page) <= 1000)
    )
      invalid("Choose a page from 1 to 1000.");
    if (titled.includes(c.operation) && c.title.length > 256)
      invalid("Shorten the title to 256 characters.");
    if (writes.includes(c.operation) && !isExpression(c))
      validateGitHubBody(c.operation, c.value);
  },
});
