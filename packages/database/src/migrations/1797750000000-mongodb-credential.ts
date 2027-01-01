import type { MigrationInterface, QueryRunner } from "typeorm";
export class MongodbCredential1797750000000 implements MigrationInterface {
  async up(runner: QueryRunner) {
    await runner.query(`ALTER TABLE credentials DROP CONSTRAINT credentials_kind_check,
 ADD CONSTRAINT credentials_kind_check CHECK(kind IN ('apiKey','bearer','webhook','slackBot','githubPat','googleOAuth','postgres','mysql','mongodb'))`);
  }
  async down(runner: QueryRunner) {
    await runner.query(`ALTER TABLE credentials DROP CONSTRAINT credentials_kind_check,
 ADD CONSTRAINT credentials_kind_check CHECK(kind IN ('apiKey','bearer','webhook','slackBot','githubPat','googleOAuth','postgres','mysql'))`);
  }
}
