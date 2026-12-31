import type { WebhookStatus } from "@workflow/contracts";
import { githubActions, githubEvents } from "@workflow/node-definitions";
import { Button } from "@workflow/ui";
import { CircleCheck, Clock, TriangleAlert } from "lucide-react";

export function githubExample(config: Record<string, string>) {
  const { event, repository, action } = config;
  const branch = config.branch || "main",
    issue = { number: 42, title: "Update release notes", state: "open" };
  const examples: Record<string, object> = {
    push: {
      branch,
      ref: `refs/heads/${branch}`,
      after: "abc123",
      head_commit: { message: "Publish release notes" },
    },
    pull_request: {
      branch,
      number: 42,
      pull_request: { ...issue, base: { ref: branch }, head: { ref: "docs" } },
    },
    issues: { issue },
    issue_updates: {
      issue: { ...issue, id: 123, updated_at: "2026-01-01T00:00:00Z" },
    },
    issue_comment: { issue, comment: { body: "Ready to review" } },
    release: { release: { tag_name: "v1.0.0", name: "First release" } },
    star: { starred_at: "2026-01-01T00:00:00Z" },
    fork: { forkee: { full_name: "developer/demo" } },
    create: { branch, ref: branch, ref_type: "branch" },
    workflow_run: {
      branch,
      workflow_run: {
        name: "CI",
        head_branch: branch,
        status: "completed",
        conclusion: "success",
      },
    },
  };
  return JSON.stringify(
    {
      method: "POST",
      eventId: "example-1",
      headers: { "content-type": "application/json" },
      query: {},
      body: {
        provider: "github",
        type: event,
        data: {
          repository: { full_name: repository || "owner/demo" },
          sender:
            event === "issue_updates" ? undefined : { login: "developer" },
          action: action || githubActions[event]?.[0],
          ...examples[event],
        },
      },
    },
    null,
    2,
  );
}
export function GithubTriggerPanel({
  status,
  config,
  activate,
  disabled,
  version,
}: {
  status: WebhookStatus;
  config?: Record<string, string>;
  activate: () => void;
  disabled: boolean;
  version: number;
}) {
  const hook = status.github;
  const poll =
    status.subscription?.provider === "github" &&
    status.subscription.mode === "poll"
      ? status.subscription
      : null;
  const polling = config?.event === "issue_updates";
  const Icon =
    hook?.state === "active"
      ? CircleCheck
      : hook?.state === "retrying"
        ? TriangleAlert
        : Clock;
  return (
    <div className="grid gap-3 text-xs">
      {poll && (
        <div role="status" className="grid gap-2 rounded-md border p-3">
          <strong className="flex items-center gap-2">
            {poll.failures ? (
              <TriangleAlert className="size-4 text-destructive" />
            ) : (
              <Clock className="size-4" />
            )}{" "}
            {poll.failures
              ? "Issue polling needs attention"
              : "Polling GitHub issues"}
          </strong>
          {poll.failures > 0 && (
            <span>
              Check issue read access and connection status. Failed checks:{" "}
              {poll.failures}
            </span>
          )}
          {poll.lastCheckedAt && (
            <span>
              Last checked {new Date(poll.lastCheckedAt).toLocaleString()}
            </span>
          )}
          {poll.nextAt && (
            <span>Next check {new Date(poll.nextAt).toLocaleString()}</span>
          )}
          <span className="text-muted-foreground">
            {poll.lastReceivedAt
              ? `Last update ${new Date(poll.lastReceivedAt).toLocaleString()}`
              : "No updates received yet"}
          </span>
        </div>
      )}
      {hook && (
        <div className="grid gap-2 rounded-md border p-3" role="status">
          <strong className="flex gap-2 items-center">
            <Icon className="size-4" />
            {hook.state === "active"
              ? "Listening on GitHub"
              : hook.state === "retrying"
                ? "Registration needs attention"
                : "Registering webhook"}
          </strong>
          <span className="break-all">
            {hook.repository} ·{" "}
            {githubEvents[hook.event as keyof typeof githubEvents]}
          </span>
          {hook.failures > 0 && (
            <span>
              Check repository permissions and the connection. Retrying{" "}
              {new Date(hook.nextAt).toLocaleString()}.
            </span>
          )}
          <span className="text-muted-foreground">
            {status.subscription?.lastReceivedAt
              ? `Last event ${new Date(status.subscription.lastReceivedAt).toLocaleString()}`
              : "No matching events yet"}
          </span>
        </div>
      )}
      {!!status.githubCleanup && (
        <span role="status">
          Removing {status.githubCleanup} GitHub webhook(s). Keep the connection
          active until cleanup finishes.
        </span>
      )}
      {config &&
        (status.activeVersionId ? (
          <p>Deactivate the current version before switching subscriptions.</p>
        ) : (
          <>
            {polling && (
              <p>
                Check for issue updates every minute from activation. Pull
                requests are excluded.
              </p>
            )}
            {!polling && !status.githubReady && (
              <p role="status">
                Set WORKFLOW_WEBHOOK_BASE_URL to a public HTTPS address on the
                API before activation.
              </p>
            )}
            <Button
              disabled={disabled || (!polling && !status.githubReady)}
              onClick={activate}
            >
              Activate GitHub v{version}
            </Button>
            {disabled && (
              <span>Save and publish this version before activation.</span>
            )}
          </>
        ))}
    </div>
  );
}
