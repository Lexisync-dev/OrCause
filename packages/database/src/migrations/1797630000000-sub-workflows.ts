import type { MigrationInterface, QueryRunner } from "typeorm";

export class SubWorkflows1797630000000 implements MigrationInterface {
  async up(runner: QueryRunner) {
    await runner.query(`
      ALTER TABLE workflow_runs
        ADD COLUMN parent_run_id uuid,
        ADD COLUMN parent_version_id uuid,
        ADD COLUMN parent_node_key text,
        ADD COLUMN waiting_for_run_id uuid,
        ADD CONSTRAINT child_origin CHECK (
          (parent_run_id IS NULL AND parent_version_id IS NULL AND parent_node_key IS NULL)
          OR (parent_run_id IS NOT NULL AND parent_version_id IS NOT NULL AND parent_node_key IS NOT NULL
              AND parent_run_id <> id AND use_run_input AND retry_of IS NULL AND rerun_of IS NULL AND error_of IS NULL)),
        ADD FOREIGN KEY(parent_run_id, parent_version_id) REFERENCES workflow_runs(id, version_id),
        ADD FOREIGN KEY(parent_version_id, parent_node_key) REFERENCES workflow_nodes(version_id, node_key),
        ADD UNIQUE(id, parent_run_id, parent_node_key),
        DROP CONSTRAINT wait_deadline,
        ADD CONSTRAINT wait_target CHECK (
          num_nonnulls(resume_at,waiting_for_run_id) = CASE WHEN status::text='waiting' THEN 1 ELSE 0 END
          AND (waiting_for_run_id IS NULL OR wait_node IS NOT NULL));
      ALTER TABLE workflow_runs ADD CONSTRAINT child_wait_owner
        FOREIGN KEY(waiting_for_run_id,id,wait_node) REFERENCES workflow_runs(id,parent_run_id,parent_node_key);
      CREATE UNIQUE INDEX one_child_per_call ON workflow_runs(parent_run_id,parent_node_key) WHERE parent_run_id IS NOT NULL;
      CREATE INDEX pending_child_runs ON workflow_runs(queued_at,id) WHERE parent_run_id IS NOT NULL AND status='queued';
      CREATE INDEX waiting_on_child ON workflow_runs(waiting_for_run_id) WHERE waiting_for_run_id IS NOT NULL;
    `);
  }

  async down(runner: QueryRunner) {
    await runner.query(`
      DO $$ BEGIN IF EXISTS (SELECT 1 FROM workflow_runs WHERE parent_run_id IS NOT NULL)
        OR EXISTS (SELECT 1 FROM workflow_nodes WHERE kind='subWorkflow') THEN
        RAISE EXCEPTION 'Cannot discard sub-workflow definitions or run history';
      END IF; END $$;
      ALTER TABLE workflow_runs DROP CONSTRAINT child_wait_owner,
        DROP COLUMN waiting_for_run_id, DROP COLUMN parent_run_id,
        DROP COLUMN parent_version_id, DROP COLUMN parent_node_key,
        ADD CONSTRAINT wait_deadline CHECK ((status::text='waiting')=(resume_at IS NOT NULL));
    `);
  }
}
