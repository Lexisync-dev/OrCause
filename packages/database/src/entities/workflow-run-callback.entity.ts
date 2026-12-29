import type { JsonObject } from "@workflow/types";
import { Column, Entity, PrimaryGeneratedColumn, Unique } from "typeorm";

@Entity("workflow_run_callbacks")
@Unique(["runId", "nodeKey"])
export class WorkflowRunCallbackEntity {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column("uuid", { name: "run_id" }) runId!: string;
  @Column("uuid", { name: "version_id" }) versionId!: string;
  @Column("text", { name: "node_key" }) nodeKey!: string;
  @Column("timestamptz", { name: "expires_at" }) expiresAt!: Date;
  @Column("timestamptz", { name: "received_at", nullable: true })
  receivedAt!: Date | null;
  @Column("jsonb", { nullable: true }) body!: JsonObject | null;
}
