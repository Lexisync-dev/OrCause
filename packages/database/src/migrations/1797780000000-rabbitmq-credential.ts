import type { MigrationInterface, QueryRunner } from "typeorm";
export class RabbitmqCredential1797780000000 implements MigrationInterface {
  async up(runner: QueryRunner) {
    await runner.query(`ALTER TABLE credentials DROP CONSTRAINT credentials_kind_check,
 ADD CONSTRAINT credentials_kind_check CHECK(kind IN ('apiKey','bearer','webhook','slackBot','githubPat','googleOAuth','postgres','mysql','mongodb','redis','rabbitmq'))`);
  }
  async down(runner: QueryRunner) {
    await runner.query(`ALTER TABLE credentials DROP CONSTRAINT credentials_kind_check,
 ADD CONSTRAINT credentials_kind_check CHECK(kind IN ('apiKey','bearer','webhook','slackBot','githubPat','googleOAuth','postgres','mysql','mongodb','redis'))`);
  }
}
