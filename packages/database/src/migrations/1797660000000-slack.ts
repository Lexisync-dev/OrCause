import type { MigrationInterface, QueryRunner } from "typeorm";
export class Slack1797660000000 implements MigrationInterface {
  async up(runner: QueryRunner) {
    await runner.query(
      "ALTER TABLE credentials DROP CONSTRAINT credentials_kind_check, ADD CONSTRAINT credentials_kind_check CHECK(kind IN ('apiKey','bearer','webhook','slackBot'))",
    );
  }
  async down(runner: QueryRunner) {
    await runner.query(
      "ALTER TABLE credentials DROP CONSTRAINT credentials_kind_check, ADD CONSTRAINT credentials_kind_check CHECK(kind IN ('apiKey','bearer','webhook'))",
    );
  }
}
