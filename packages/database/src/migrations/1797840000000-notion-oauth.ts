import type { MigrationInterface, QueryRunner } from "typeorm";

export class NotionOAuth1797840000000 implements MigrationInterface {
  async up(runner: QueryRunner) {
    await this.constraints(runner, true);
  }
  async down(runner: QueryRunner) {
    // Reapplying the old checks rejects rollback while any grants remain.
    await this.constraints(runner, false);
  }
  private async constraints(runner: QueryRunner, enabled: boolean) {
    await runner.query(`
      ALTER TABLE oauth_authorizations DROP CONSTRAINT oauth_authorizations_provider_check,
        ADD CONSTRAINT oauth_authorizations_provider_check CHECK (provider IN ('github','slack','google'${enabled ? ",'notion'" : ""}));
      ALTER TABLE credentials DROP CONSTRAINT credentials_oauth_provider,
        ADD CONSTRAINT credentials_oauth_provider CHECK (
          (oauth IS NULL AND kind <> 'googleOAuth') OR
          (oauth IS NOT NULL AND jsonb_typeof(oauth)='object' AND oauth ? 'subject'
          AND COALESCE(oauth->>'provider','')=CASE kind
            WHEN 'githubPat' THEN 'github' WHEN 'slackBot' THEN 'slack' WHEN 'googleOAuth' THEN 'google'
            ${enabled ? "WHEN 'notion' THEN 'notion'" : ""} ELSE 'unsupported' END
          AND kind IN ('githubPat','slackBot','googleOAuth'${enabled ? ",'notion'" : ""})));
    `);
  }
}
