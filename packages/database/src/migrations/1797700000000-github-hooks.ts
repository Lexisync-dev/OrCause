import type { MigrationInterface, QueryRunner } from "typeorm";
export class GithubHooks1797700000000 implements MigrationInterface {
  async up(runner: QueryRunner) {
    await runner.query(`
 CREATE TABLE github_hooks (
 id uuid PRIMARY KEY,
 trigger_id uuid NOT NULL REFERENCES workflow_triggers(id),
 credential_id uuid NOT NULL REFERENCES credentials(id),
 repository text NOT NULL,event text NOT NULL,callback text NOT NULL UNIQUE,
 key_id text NOT NULL,ciphertext bytea NOT NULL,
 remote_id text, removing boolean NOT NULL DEFAULT false,
 lease uuid, next_at timestamptz NOT NULL DEFAULT now(),
 failures integer NOT NULL DEFAULT 0 CHECK(failures>=0),
 checked_at timestamptz
 );
 CREATE INDEX github_hooks_due ON github_hooks(next_at);
 CREATE INDEX github_hooks_trigger ON github_hooks(trigger_id);
 `);
  }
  async down(runner: QueryRunner) {
    await runner.query(`
 DO $$ BEGIN IF EXISTS(SELECT 1 FROM github_hooks) THEN RAISE EXCEPTION 'Deactivate and drain GitHub hooks before rollback'; END IF; END $$;
 DROP TABLE github_hooks;`);
  }
}
