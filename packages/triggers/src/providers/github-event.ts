import { object } from "@workflow/node-definitions";
import type { JsonObject } from "@workflow/types";
import { TriggerError } from "../event";
import { validateEvent } from "./contracts";
import { githubBranch, matchesGithub } from "./github-filter";
export type GithubDelivery = {
  raw: Buffer;
  signature: string;
  deliveryId: string;
  event: string;
  hookId: string;
};
function invalid(): never {
  throw new TriggerError(400, "Invalid GitHub delivery.");
}
function fields(value: unknown, keys: string[]) {
  if (!object(value)) invalid();
  const result: JsonObject = {};
  for (const k of keys) {
    const v = value[k];
    if (
      v === null ||
      typeof v === "number" ||
      typeof v === "boolean" ||
      typeof v === "string"
    )
      result[k] = v;
  }
  return result;
}
// Keep the workflow envelope bounded. Never persist headers, hook configuration,
// installation tokens or the complete provider payload.
export function githubEvent(
  config: Record<string, string>,
  { raw, deliveryId, event }: GithubDelivery,
) {
  if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(deliveryId))
    invalid();
  let payload: unknown;
  try {
    payload = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(raw));
  } catch {
    invalid();
  }
  if (
    !object(payload) ||
    !object(payload.repository) ||
    typeof payload.repository.full_name !== "string" ||
    payload.repository.full_name.toLowerCase() !==
      config.repository.toLowerCase()
  )
    invalid();
  if (event === "ping" || !matchesGithub(config, event, payload)) return null;
  const data: JsonObject = {
    repository: fields(payload.repository, [
      "id",
      "full_name",
      "default_branch",
      "private",
      "html_url",
    ]),
    sender: fields(payload.sender, ["id", "login"]),
    ...fields(payload, [
      "action",
      "ref",
      "ref_type",
      "number",
      "before",
      "after",
      "created",
      "deleted",
      "forced",
    ]),
  };
  const branch = githubBranch(event, payload);
  if (typeof branch === "string") data.branch = branch;
  const common = ["id", "number", "title", "state", "html_url"];
  switch (event) {
    case "push":
      if (typeof data.ref !== "string" || typeof data.after !== "string")
        invalid();
      if (payload.head_commit)
        data.head_commit = fields(payload.head_commit, [
          "id",
          "message",
          "url",
          "timestamp",
        ]);
      break;
    case "create":
      if (
        typeof data.ref !== "string" ||
        !["branch", "tag"].includes(String(data.ref_type))
      )
        invalid();
      break;
    case "pull_request": {
      const pr = payload.pull_request;
      if (!object(pr)) invalid();
      data.pull_request = {
        ...fields(pr, [...common, "merged", "draft"]),
        base: fields(pr.base, ["ref", "sha"]),
        head: fields(pr.head, ["ref", "sha"]),
      };
      break;
    }
    case "issue_comment":
    case "issues":
      data.issue = fields(payload.issue, common);
      if (event === "issue_comment")
        data.comment = fields(payload.comment, ["id", "body", "html_url"]);
      break;
    case "release":
      data.release = fields(payload.release, [
        "id",
        "tag_name",
        "name",
        "html_url",
        "draft",
        "prerelease",
      ]);
      break;
    case "workflow_run":
      data.workflow_run = fields(payload.workflow_run, [
        "id",
        "name",
        "status",
        "conclusion",
        "head_branch",
        "head_sha",
        "html_url",
        "run_number",
      ]);
      break;
    case "fork":
      data.forkee = fields(payload.forkee, ["id", "full_name", "html_url"]);
      break;
    case "star":
      data.starred_at = payload.starred_at ?? null;
      break;
    default:
      invalid();
  }
  return validateEvent({
    id: deliveryId.toLowerCase(),
    type: event,
    body: data,
  });
}
