import type {
  ApprovalDecision,
  ApprovalReview,
  NodeHistory,
} from "@workflow/contracts";
import { Button, Textarea } from "@workflow/ui";
import { Check, UserRoundCheck, X } from "lucide-react";
import { useId, useState } from "react";
import {
  approvalAccess,
  decideApproval,
  inspectRun,
} from "../../../lib/api/actions";
import { apiMessage } from "../../../lib/query/client";
import { workflowKeys } from "../../../lib/query/keys";
import { useApiMutation, useApiQuery } from "../../../lib/query/useApi";

export function ApprovalRecord({ outcome }: { outcome: ApprovalDecision }) {
  return (
    <div className="grid gap-1 text-xs text-muted-foreground wrap-anywhere">
      <strong className="text-foreground">
        {outcome.decision === "approved" ? "Approved" : "Rejected"} by{" "}
        {outcome.decidedBy === "local" ? "local operator" : outcome.decidedBy}
      </strong>
      <time dateTime={outcome.decidedAt}>
        {new Date(outcome.decidedAt).toLocaleString()}
      </time>
      {outcome.comment && (
        <p className="whitespace-pre-wrap">{outcome.comment}</p>
      )}
    </div>
  );
}

export function ApprovalWait({
  approval,
  runId,
  workflowId,
  inputs,
}: {
  approval: ApprovalReview;
  runId: string;
  workflowId?: string;
  inputs?: NodeHistory["inputs"];
}) {
  const [choice, choose] = useState<ApprovalDecision["decision"]>();
  const [comment, setComment] = useState("");
  const label = useId();
  const expires = new Date(approval.expiresAt);
  const pending = !approval.outcome && expires.getTime() > Date.now();
  const access = useApiQuery(["approval-access"], approvalAccess, {
    enabled: pending,
    gcTime: 0,
  });
  const review = useApiQuery(
    workflowKeys.detail(workflowId ?? "", runId),
    () => inspectRun(workflowId ?? "", runId),
    { enabled: pending && !!workflowId && !inputs, gcTime: 0 },
  );
  const data =
    inputs ??
    review.data?.nodes.find((n) => n.approval?.id === approval.id)?.inputs;
  const send = useApiMutation(decideApproval, [
    workflowKeys.result(runId),
    ["history"],
    ["run"],
    ["workspace-runs"],
    ["notifications"],
  ]);
  if (approval.outcome) return <ApprovalRecord outcome={approval.outcome} />;
  if (!pending || send.isSuccess)
    return (
      <p role="status" className="text-sm">
        {send.isSuccess ? "Decision recorded." : "Deadline reached."} Waiting
        for a worker…
      </p>
    );
  return (
    <section
      aria-label="Human approval"
      className="grid min-w-0 gap-3 rounded-lg border border-border-subtle bg-muted/30 p-4 text-sm"
    >
      <header className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="flex items-center gap-2 font-medium text-foreground">
          <UserRoundCheck size={16} aria-hidden />
          Review required
        </span>
        <time dateTime={approval.expiresAt}>
          Due {expires.toLocaleString()}
        </time>
      </header>
      <strong className="wrap-anywhere whitespace-pre-wrap">
        {approval.prompt}
      </strong>
      {data?.length ? (
        <details open>
          <summary className="cursor-pointer text-xs text-muted-foreground">
            Request input
          </summary>
          <pre className="mt-2 max-h-44 overflow-auto rounded border bg-background p-3 text-xs">
            {JSON.stringify(data[0].value, null, 2)}
          </pre>
        </details>
      ) : (
        <p role="status">
          {review.error
            ? "Could not load the request. Reopen the run."
            : "Loading input…"}
        </p>
      )}
      {access.error ? (
        <p role="alert">Unable to check approval access.</p>
      ) : access.data && !access.data.canDecide ? (
        <p className="text-xs text-muted-foreground">
          Sign in with a workspace approver token to decide.
        </p>
      ) : choice ? (
        <>
          <label htmlFor={label}>Comment (optional)</label>
          <Textarea
            id={label}
            rows={2}
            maxLength={500}
            placeholder="Explain your decision"
            disabled={send.isPending}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
          />
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button
              size="sm"
              variant="ghost"
              disabled={send.isPending}
              onClick={() => choose(undefined)}
            >
              Back
            </Button>
            <Button
              size="sm"
              variant={choice === "approved" ? "default" : "destructive"}
              disabled={
                send.isPending || !access.data?.canDecide || !data?.length
              }
              onClick={() =>
                send.mutate([runId, approval.id, choice, comment.trim()])
              }
            >
              {choice === "approved" ? "Confirm approval" : "Confirm rejection"}
            </Button>
          </div>
        </>
      ) : (
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={!access.data?.canDecide || !data?.length}
            onClick={() => choose("rejected")}
          >
            <X />
            Reject
          </Button>
          <Button
            size="sm"
            disabled={!access.data?.canDecide || !data?.length}
            onClick={() => choose("approved")}
          >
            <Check />
            Approve
          </Button>
        </div>
      )}
      {send.error && (
        <p role="alert" className="text-destructive">
          {apiMessage(
            send.error,
            "Could not confirm the decision. Refresh the run.",
          )}
        </p>
      )}
    </section>
  );
}
