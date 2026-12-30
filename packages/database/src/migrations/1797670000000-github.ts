import type { MigrationInterface, QueryRunner } from "typeorm";
export class Github1797670000000 implements MigrationInterface {
  async up(runner: QueryRunner) {
    await runner.query(
      "ALTER TABLE credentials DROP CONSTRAINT credentials_kind_check, ADD CONSTRAINT credentials_kind_check CHECK(kind IN ('apiKey','bearer','webhook','slackBot','githubPat'))",
    );
  }
  async down(runner: QueryRunner) {
    await runner.query(
      "ALTER TABLE credentials DROP CONSTRAINT credentials_kind_check, ADD CONSTRAINT credentials_kind_check CHECK(kind IN ('apiKey','bearer','webhook','slackBot'))",
    );
  }
}
