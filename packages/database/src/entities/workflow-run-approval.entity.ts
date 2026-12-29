import type { ApprovalDecision } from "@workflow/types";
import { Column, Entity, PrimaryGeneratedColumn, Unique } from "typeorm";

@Entity("workflow_run_approvals")
@Unique(["runId", "nodeKey"])
export class WorkflowRunApprovalEntity {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column("uuid", { name: "run_id" }) runId!: string;
  @Column("uuid", { name: "version_id" }) versionId!: string;
  @Column("text", { name: "node_key" }) nodeKey!: string;
  @Column("text") prompt!: string;
  @Column("timestamptz", {
    name: "requested_at",
    default: () => "clock_timestamp()",
  })
  requestedAt!: Date;
  @Column("timestamptz", { name: "expires_at" }) expiresAt!: Date;
  @Column("text", { nullable: true }) decision!:
    | ApprovalDecision["decision"]
    | null;
  @Column("text", { name: "decided_by", nullable: true }) decidedBy!:
    | string
    | null;
  @Column("timestamptz", { name: "decided_at", nullable: true })
  decidedAt!: Date | null;
  @Column("text", { nullable: true }) comment!: string | null;

  outcome(): ApprovalDecision | null {
    if (!this.decision) return null;
    if (!this.decidedBy || !this.decidedAt || this.comment === null)
      throw new Error("Incomplete approval record.");
    return {
      decision: this.decision,
      decidedBy: this.decidedBy,
      decidedAt: this.decidedAt.toISOString(),
      comment: this.comment,
    };
  }
}
