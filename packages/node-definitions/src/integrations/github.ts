import { defineCredential, defineNode } from "@workflow/sdk";
import { integrationDefinition } from "../core/integration-definition";
import { valueMode } from "../core/node-property";
import { invalid, isExpression, validCredentialId } from "../core/validation";
import { validRef, validRepository } from "./github-path";
export const githubOperations = {
  getRepository: "Get repository",
  getBranch: "Get branch",
  listBranches: "List branches",
  getCommit: "Get commit",
  listCommits: "List commits",
  createPull: "Create pull request",
  getPull: "Get pull request",
  listPulls: "List open pull requests",
  commentPull: "Comment on pull request",
  createIssue: "Create issue",
  getIssue: "Get issue",
  listIssues: "List open issues",
  commentIssue: "Comment on issue",
};
const numbered = ["getIssue", "commentIssue", "getPull", "commentPull"];
export const githubWrites = [
  "createIssue",
  "commentIssue",
  "createPull",
  "commentPull",
];
const titled = ["createIssue", "createPull"];
const lists = ["listIssues", "listPulls", "listBranches", "listCommits"];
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
      oauthAction: "github",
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
      key: "branch",
      type: "string",
      label: "Branch or ref",
      default: "",
      when: when(["createPull", "listCommits", "getCommit", "getBranch"]),
    },
    {
      key: "base",
      type: "string",
      label: "Base branch",
      default: "",
      when: when(["createPull"]),
      required: true,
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
      when: when(githubWrites),
    },
    {
      key: "value",
      type: "string",
      label: "Body",
      default: "",
      expressionMode: "valueMode",
      multiline: true,
      when: when(githubWrites),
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
    if (
      (["getBranch", "getCommit"].includes(c.operation) ||
        (c.operation === "listCommits" && c.branch)) &&
      !validRef(c.branch)
    )
      invalid("Enter a valid branch or ref.");
    if (
      c.operation === "createPull" &&
      (!validRef(c.branch) || !validRef(c.base) || c.branch === c.base)
    )
      invalid("Select different head and base branches.");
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
    if (githubWrites.includes(c.operation) && !isExpression(c))
      validateGitHubBody(c.operation, c.value);
  },
});
