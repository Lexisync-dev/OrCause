import type { MigrationInterface, QueryRunner } from "typeorm";
export class StreamSubscriptions1797760000000 implements MigrationInterface {
  async up(runner: QueryRunner) {
    await runner.query(`ALTER TABLE trigger_subscriptions
 DROP CONSTRAINT trigger_subscriptions_mode_check,
 DROP CONSTRAINT trigger_subscriptions_check,
 ADD CONSTRAINT trigger_subscriptions_mode_check CHECK(mode IN ('webhook','poll','stream')),
 ADD CONSTRAINT trigger_subscriptions_check CHECK(
 (mode='poll' AND next_at IS NOT NULL) OR
 (mode='webhook' AND next_at IS NULL) OR
 (mode='stream' AND cursor IS NOT NULL AND source_id IS NOT NULL AND (next_at IS NOT NULL OR (failures>0 AND lease IS NULL)))
 )`);
  }
  async down(runner: QueryRunner) {
    // Active streams block downgrade. Dropping checkpoints would silently lose events.
    await runner.query(`ALTER TABLE trigger_subscriptions
 DROP CONSTRAINT trigger_subscriptions_mode_check,
 DROP CONSTRAINT trigger_subscriptions_check,
 ADD CONSTRAINT trigger_subscriptions_mode_check CHECK(mode IN ('webhook','poll')),
 ADD CONSTRAINT trigger_subscriptions_check CHECK((mode='poll')=(next_at IS NOT NULL))`);
  }
}
