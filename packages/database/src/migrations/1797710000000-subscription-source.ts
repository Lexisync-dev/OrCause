import type { MigrationInterface, QueryRunner } from "typeorm";
export class SubscriptionSource1797710000000 implements MigrationInterface {
  async up(runner: QueryRunner) {
    await runner.query(`
 ALTER TABLE trigger_subscriptions ADD COLUMN source_id text;
 CREATE INDEX trigger_event_sources ON trigger_subscriptions(provider,source_id,event) WHERE source_id IS NOT NULL;
 `);
  }
  async down(runner: QueryRunner) {
    await runner.query(`
 DO $$ BEGIN IF EXISTS(SELECT 1 FROM trigger_subscriptions WHERE source_id IS NOT NULL) THEN RAISE EXCEPTION 'Deactivate source-bound subscriptions before rollback'; END IF; END $$;
 ALTER TABLE trigger_subscriptions DROP COLUMN source_id;`);
  }
}
