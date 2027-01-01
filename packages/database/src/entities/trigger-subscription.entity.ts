import { Column, Entity, PrimaryColumn, PrimaryGeneratedColumn } from "typeorm";
@Entity("trigger_subscriptions")
export class TriggerSubscriptionEntity {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column("uuid", { name: "trigger_id", unique: true }) triggerId!: string;
  @Column("text") provider!: string;
  @Column("text", { name: "source_id", nullable: true }) sourceId!:
    | string
    | null;
  @Column("text") event!: string;
  @Column("text") mode!: "webhook" | "poll" | "stream";
  @Column("text", { nullable: true }) cursor!: string | null;
  @Column("timestamptz", { name: "next_at", nullable: true })
  nextAt!: Date | null;
  @Column("timestamptz", { name: "last_checked_at", nullable: true })
  lastCheckedAt!: Date | null;
  @Column("timestamptz", { name: "last_received_at", nullable: true })
  lastReceivedAt!: Date | null;
  @Column("uuid", { nullable: true }) lease!: string | null;
  @Column("integer", { default: 0 }) failures!: number;
}
@Entity("integration_events")
export class IntegrationEventEntity {
  @PrimaryColumn("uuid", { name: "trigger_id" }) triggerId!: string;
  @PrimaryColumn("text") provider!: string;
  @PrimaryColumn("text", { name: "event_id" }) eventId!: string;
  @Column("uuid", { name: "run_id", unique: true }) runId!: string;
  @Column("timestamptz", { name: "created_at", default: () => "now()" })
  createdAt!: Date;
  @Column("timestamptz", { name: "dispatched_at", nullable: true })
  dispatchedAt!: Date | null;
}
