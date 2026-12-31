import { object } from "@workflow/node-definitions";
export function githubBranch(event: string, payload: Record<string, unknown>) {
  const { ref, pull_request, workflow_run } = payload;
  if (
    event === "push" &&
    typeof ref === "string" &&
    ref.startsWith("refs/heads/")
  )
    return ref.slice(11);
  if (event === "create" && payload.ref_type === "branch") return ref;
  if (
    event === "pull_request" &&
    object(pull_request) &&
    object(pull_request.base)
  )
    return pull_request.base.ref;
  if (event === "workflow_run" && object(workflow_run))
    return workflow_run.head_branch;
}
export function matchesGithub(
  config: Record<string, string>,
  event: string,
  payload: Record<string, unknown>,
) {
  return (
    event === config.event &&
    (!config.action || config.action === payload.action) &&
    (!config.branch || config.branch === githubBranch(event, payload))
  );
}
