import type { MigrationInterface, QueryRunner } from "typeorm";

export class HumanApprovals1797650000000 implements MigrationInterface {
  async up(runner: QueryRunner) {
    await runner.query(`
      CREATE TABLE workflow_run_approvals (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        run_id uuid NOT NULL,
        version_id uuid NOT NULL,
        node_key text NOT NULL,
        prompt text NOT NULL CHECK (length(prompt) BETWEEN 1 AND 500),
        requested_at timestamptz NOT NULL DEFAULT clock_timestamp(),
        expires_at timestamptz NOT NULL,
        decision text CHECK (decision IN ('approved','rejected')),
        decided_by text CHECK (decided_by='local' OR decided_by ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'),
        decided_at timestamptz,
        comment text CHECK (length(comment)<=500),
        UNIQUE (run_id,node_key),
        FOREIGN KEY (run_id,version_id) REFERENCES workflow_runs(id,version_id) ON DELETE CASCADE,
        FOREIGN KEY (version_id,node_key) REFERENCES workflow_nodes(version_id,node_key),
        CHECK (num_nonnulls(decision,decided_by,decided_at,comment) IN (0,4)),
        CHECK (decided_at < expires_at)
      )
    `);
  }
  async down(runner: QueryRunner) {
    await runner.query(`
      DO $$ BEGIN IF EXISTS (SELECT 1 FROM workflow_run_approvals)
        OR EXISTS (SELECT 1 FROM workflow_nodes WHERE kind='humanApproval') THEN
        RAISE EXCEPTION 'Cannot discard human approval definitions or decisions';
      END IF; END $$;
      DROP TABLE workflow_run_approvals
    `);
  }
}
