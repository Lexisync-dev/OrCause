import type { MigrationInterface, QueryRunner } from "typeorm";

export class MicrosoftOAuth1797850000000 implements MigrationInterface {
  async up(runner: QueryRunner) {
    await this.constraints(runner, true);
  }
  async down(runner: QueryRunner) {
    // Reapplying the old checks rejects rollback while any grants remain.
    await this.constraints(runner, false);
  }
  private async constraints(runner: QueryRunner, enabled: boolean) {
    await runner.query(`
      ALTER TABLE credentials DROP CONSTRAINT credentials_kind_check, DROP CONSTRAINT credentials_check,
 ADD CONSTRAINT credentials_kind_check CHECK(kind IN ('apiKey','bearer','webhook','slackBot','githubPat','googleOAuth','postgres','mysql','mongodb','redis','rabbitmq','kafka','s3','discord','telegram','notion'${enabled ? ",'microsoftOAuth'" : ""})),
 ADD CONSTRAINT credentials_check CHECK ((revoked_at IS NULL AND key_id IS NOT NULL AND ciphertext IS NOT NULL AND octet_length(ciphertext) BETWEEN 29 AND (CASE WHEN kind='microsoftOAuth' THEN 17436 ELSE 4124 END))
 OR (revoked_at IS NOT NULL AND key_id IS NULL AND ciphertext IS NULL));
 ALTER TABLE oauth_authorizations DROP CONSTRAINT oauth_authorizations_provider_check,
        ADD CONSTRAINT oauth_authorizations_provider_check CHECK (provider IN ('github','slack','google','notion'${enabled ? ",'microsoft'" : ""}));
      ALTER TABLE credentials DROP CONSTRAINT credentials_oauth_provider,
        ADD CONSTRAINT credentials_oauth_provider CHECK (
          (oauth IS NULL AND kind NOT IN ('googleOAuth','microsoftOAuth')) OR
          (oauth IS NOT NULL AND jsonb_typeof(oauth)='object' AND oauth ? 'subject'
          AND COALESCE(oauth->>'provider','')=CASE kind
            WHEN 'githubPat' THEN 'github' WHEN 'slackBot' THEN 'slack' WHEN 'googleOAuth' THEN 'google'
            WHEN 'notion' THEN 'notion' ${enabled ? "WHEN 'microsoftOAuth' THEN 'microsoft'" : ""} ELSE 'unsupported' END
          AND kind IN ('githubPat','slackBot','googleOAuth','notion'${enabled ? ",'microsoftOAuth'" : ""})));
    `);
  }
}
