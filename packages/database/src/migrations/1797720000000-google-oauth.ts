import type { MigrationInterface, QueryRunner } from "typeorm";
export class GoogleOAuth1797720000000 implements MigrationInterface {
  async up(runner: QueryRunner) {
    await runner.query(`
 ALTER TABLE oauth_authorizations DROP CONSTRAINT oauth_authorizations_provider_check,
 ADD CONSTRAINT oauth_authorizations_provider_check CHECK (provider IN ('github','slack','google'));
 ALTER TABLE credentials DROP CONSTRAINT credentials_kind_check, DROP CONSTRAINT credentials_oauth_provider,
 ADD CONSTRAINT credentials_kind_check CHECK(kind IN ('apiKey','bearer','webhook','slackBot','githubPat','googleOAuth')),
 ADD CONSTRAINT credentials_oauth_provider CHECK(
 (oauth IS NULL AND kind <> 'googleOAuth') OR
 (oauth IS NOT NULL AND jsonb_typeof(oauth)='object' AND oauth ? 'subject' AND
 COALESCE(oauth->>'provider','')=CASE kind WHEN 'githubPat' THEN 'github' WHEN 'slackBot' THEN 'slack' WHEN 'googleOAuth' THEN 'google' ELSE NULL END
 AND kind IN ('githubPat','slackBot','googleOAuth')));
 `);
  }
  async down(runner: QueryRunner) {
    await runner.query(`
 DO $$ BEGIN IF EXISTS(SELECT 1 FROM credentials WHERE kind='googleOAuth') OR EXISTS(SELECT 1 FROM oauth_authorizations WHERE provider='google') THEN RAISE EXCEPTION 'Google credentials or pending grants prevent rollback'; END IF; END $$;
 ALTER TABLE oauth_authorizations DROP CONSTRAINT oauth_authorizations_provider_check,
 ADD CONSTRAINT oauth_authorizations_provider_check CHECK (provider IN ('github','slack'));
 ALTER TABLE credentials DROP CONSTRAINT credentials_kind_check, DROP CONSTRAINT credentials_oauth_provider,
 ADD CONSTRAINT credentials_kind_check CHECK(kind IN ('apiKey','bearer','webhook','slackBot','githubPat')),
 ADD CONSTRAINT credentials_oauth_provider CHECK(oauth IS NULL OR (
 jsonb_typeof(oauth)='object' AND oauth ? 'provider' AND oauth ? 'subject' AND
 ((kind='githubPat' AND oauth->>'provider'='github') OR (kind='slackBot' AND oauth->>'provider'='slack'))
 ));
 `);
  }
}
