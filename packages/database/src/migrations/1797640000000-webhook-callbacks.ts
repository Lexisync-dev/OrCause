import type { MigrationInterface, QueryRunner } from "typeorm";

export class WebhookCallbacks1797640000000 implements MigrationInterface {
  async up(runner: QueryRunner) {
    await runner.query(`
      CREATE TABLE workflow_run_callbacks (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        run_id uuid NOT NULL,
        version_id uuid NOT NULL,
        node_key text NOT NULL,
        expires_at timestamptz NOT NULL,
        received_at timestamptz,
        body jsonb,
        UNIQUE (run_id, node_key),
        FOREIGN KEY (run_id,version_id) REFERENCES workflow_runs(id,version_id) ON DELETE CASCADE,
        FOREIGN KEY (version_id,node_key) REFERENCES workflow_nodes(version_id,node_key),
        CHECK ((received_at IS NULL) = (body IS NULL)),
        CHECK (received_at < expires_at),
        CHECK (jsonb_typeof(body)='object')
      )
    `);
  }
  async down(runner: QueryRunner) {
    await runner.query(`
      DO $$ BEGIN IF EXISTS (SELECT 1 FROM workflow_run_callbacks)
        OR EXISTS (SELECT 1 FROM workflow_nodes WHERE kind='waitForWebhook') THEN
        RAISE EXCEPTION 'Cannot discard webhook waits or captured callbacks';
      END IF; END $$;
      DROP TABLE workflow_run_callbacks
    `);
  }
}
