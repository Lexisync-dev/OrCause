import type { NodeDefinition } from "../core/node-definition";
import { invalid, validCredentialId } from "../core/validation";
import { validRef, validRepository } from "../integrations/github-path";

export const githubEvents = {
  push: "Push",
  pull_request: "Pull request",
  issues: "Issue",
  issue_updates: "Issue updates (poll)",
  issue_comment: "Issue or pull request comment",
  release: "Release",
  star: "Star",
  fork: "Fork",
  create: "Branch or tag created",
  workflow_run: "Workflow run",
};
export const branchEvents = ["push", "pull_request", "create", "workflow_run"];
export const githubActions: Record<string, string[]> = {
  pull_request: [
    "opened",
    "reopened",
    "closed",
    "synchronize",
    "edited",
    "ready_for_review",
    "converted_to_draft",
    "review_requested",
    "review_request_removed",
    "assigned",
    "unassigned",
    "labeled",
    "unlabeled",
    "auto_merge_enabled",
    "auto_merge_disabled",
    "enqueued",
    "dequeued",
    "locked",
    "unlocked",
    "milestoned",
    "demilestoned",
  ],
  issues: [
    "opened",
    "edited",
    "closed",
    "reopened",
    "assigned",
    "unassigned",
    "labeled",
    "unlabeled",
    "deleted",
    "transferred",
    "pinned",
    "unpinned",
    "locked",
    "unlocked",
    "milestoned",
    "demilestoned",
    "typed",
    "untyped",
  ],
  issue_comment: ["created", "edited", "deleted"],
  release: [
    "published",
    "unpublished",
    "created",
    "edited",
    "deleted",
    "prereleased",
    "released",
  ],
  star: ["created", "deleted"],
  workflow_run: ["requested", "in_progress", "completed"],
};
export const actionEvents = Object.keys(githubActions);
export function validateGithubTrigger(
  config: Record<string, string>,
  draft = false,
) {
  const { credentialId, repository, event, branch, action } = config;
  if ((!draft || credentialId) && !validCredentialId(credentialId))
    invalid("Choose a GitHub account.");
  if ((!draft || repository) && !validRepository(repository))
    invalid("Enter owner/repository.");
  if (!Object.hasOwn(githubEvents, event)) invalid("Choose a GitHub event.");
  if (branch && (!branchEvents.includes(event) || !validRef(branch)))
    invalid("Choose a valid branch for this event.");
  if (action && !githubActions[event]?.includes(action))
    invalid("Choose a valid GitHub action.");
}
export const githubTriggerDefinition: NodeDefinition = {
  type: "githubTrigger",
  category: "triggers",
  name: "GitHub Trigger",
  color: "#6355ba",
  version: 1,
  ports: ["out"],
  properties: [
    { key: "credentialId", label: "GitHub account" },
    { key: "repository", label: "Repository" },
    { key: "event", label: "Event", options: githubEvents },
    {
      key: "action",
      label: "Action",
      when: { key: "event", values: actionEvents },
    },
    {
      key: "branch",
      label: "Branch",
      when: { key: "event", values: branchEvents },
    },
  ],
  defaults: {
    credentialId: "",
    repository: "",
    event: "push",
    action: "",
    branch: "",
  },
  hint: "Publish and activate to receive signed repository events. Use $json.body.data for event fields.",
  validate: validateGithubTrigger,
};
