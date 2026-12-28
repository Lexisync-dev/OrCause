import type { MigrationInterface, QueryRunner } from "typeorm";
export class NotificationReceipts1797620000000 implements MigrationInterface {
  async up(r: QueryRunner) {
    await r.query(`CREATE TABLE notification_receipts (
 workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
 event_id text NOT NULL, dismissed boolean NOT NULL DEFAULT false,
 PRIMARY KEY(workspace_id,event_id))`);
  }
  async down(r: QueryRunner) {
    await r.query("DROP TABLE notification_receipts");
  }
}
