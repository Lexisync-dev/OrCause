import type { MigrationInterface, QueryRunner } from "typeorm";
export class IntegrationTriggers1797690000000 implements MigrationInterface {
  async up(runner: QueryRunner) {
    await runner.query(`
 CREATE TABLE trigger_subscriptions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 trigger_id uuid NOT NULL UNIQUE REFERENCES workflow_triggers(id),
 provider text NOT NULL, event text NOT NULL,
 mode text NOT NULL CHECK (mode IN ('webhook','poll')),
 cursor text CHECK (length(cursor)<=2048), next_at timestamptz,
 last_checked_at timestamptz, last_received_at timestamptz,
 lease uuid, failures integer NOT NULL DEFAULT 0 CHECK (failures>=0),
 CHECK ((mode='poll')=(next_at IS NOT NULL))
 );
 CREATE INDEX due_trigger_polls ON trigger_subscriptions(next_at) WHERE next_at IS NOT NULL;
 CREATE TABLE integration_events (
 trigger_id uuid NOT NULL REFERENCES workflow_triggers(id), provider text NOT NULL,
 event_id text NOT NULL CHECK(length(event_id) BETWEEN 1 AND 128),
 run_id uuid NOT NULL UNIQUE REFERENCES workflow_runs(id),
 created_at timestamptz NOT NULL DEFAULT now(), dispatched_at timestamptz,
 PRIMARY KEY(trigger_id,provider,event_id)
 );
 CREATE INDEX pending_integration_events ON integration_events(created_at) WHERE dispatched_at IS NULL;
 `);
  }
  async down(runner: QueryRunner) {
    await runner.query(`
 UPDATE workflow_triggers SET active_version_id=NULL WHERE id IN (SELECT trigger_id FROM trigger_subscriptions);
 DROP TABLE integration_events,trigger_subscriptions;
 `);
  }
}
