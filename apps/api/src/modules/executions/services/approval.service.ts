import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import { LOCAL_WORKSPACE_ID } from "@workflow/database";
import type { DataSource } from "typeorm";
import { canReview } from "../../../common/guards/approval-membership";
import type { ApprovalDto } from "../dto/approval.dto";

@Injectable()
export class ApprovalService {
  constructor(@InjectDataSource() private readonly db: DataSource) {}

  decide(
    runId: string,
    approvalId: string,
    actor: string | undefined,
    body: ApprovalDto,
  ) {
    if (!actor)
      throw new ForbiddenException("Sign in as a workspace approver.");
    return this.db.transaction(async (manager) => {
      // Recheck the membership in this transaction to serialize with revocation.
      if (actor !== "local" && !(await canReview(manager, actor, true)))
        throw new ForbiddenException();
      const [target] = await manager.query(
        `
        SELECT (r.status='waiting' AND r.wait_node=a.node_key AND r.resume_at=a.expires_at) AS active
        FROM workflow_run_approvals a
        JOIN workflow_runs r ON r.id=a.run_id AND r.version_id=a.version_id
        JOIN workflow_versions v ON v.id=a.version_id
        JOIN workflows w ON w.id=v.workflow_id
        WHERE a.id=$1 AND r.id=$2 AND w.workspace_id=$3 AND w.is_playground AND w.archived_at IS NULL
        FOR UPDATE OF r`,
        [approvalId, runId, LOCAL_WORKSPACE_ID],
      );
      if (!target) throw new NotFoundException("Approval not found.");
      const closed = () =>
        new ConflictException(
          "This review has already closed. Refresh the run.",
        );
      if (!target.active) throw closed();
      // Only change the due time. The worker owns the FSM resume transition.
      const rows = await manager.query(
        `
        WITH receipt AS (
          UPDATE workflow_run_approvals a
          SET decision=$3, decided_by=$4, comment=$5, decided_at=t.at
          FROM (SELECT clock_timestamp() AS at) t
          WHERE a.id=$1 AND a.run_id=$2 AND a.decision IS NULL AND a.expires_at>t.at
          RETURNING a.run_id,a.decided_at
        ), ready AS (
          UPDATE workflow_runs r SET resume_at=receipt.decided_at
          FROM receipt WHERE r.id=receipt.run_id RETURNING r.id
        ) SELECT id FROM ready`,
        [approvalId, runId, body.decision, actor, body.comment?.trim() ?? ""],
      );
      if (!rows.length) throw closed();
      return { accepted: true };
    });
  }
}
