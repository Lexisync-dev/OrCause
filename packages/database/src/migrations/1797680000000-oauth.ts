import type { MigrationInterface, QueryRunner } from "typeorm";
export class OAuth1797680000000 implements MigrationInterface {
  async up(runner: QueryRunner) {
    await runner.query(`
ALTER TABLE credentials ADD COLUMN oauth jsonb,
ADD CONSTRAINT credentials_oauth_provider CHECK(oauth IS NULL OR (
 jsonb_typeof(oauth)='object' AND oauth ? 'provider' AND oauth ? 'subject' AND
 ((kind='githubPat' AND oauth->>'provider'='github') OR (kind='slackBot' AND oauth->>'provider'='slack'))
));
CREATE TABLE oauth_authorizations(
 digest text PRIMARY KEY CHECK(length(digest)=43),
 workspace_id uuid NOT NULL REFERENCES workspaces(id),
 provider text NOT NULL CHECK(provider IN ('github','slack')),
 credential_id uuid REFERENCES credentials(id) ON DELETE CASCADE,
 revision integer,
 expires_at timestamptz NOT NULL DEFAULT now()+interval '10 minutes',
 CHECK ((credential_id IS NULL AND revision IS NULL) OR (credential_id IS NOT NULL AND revision IS NOT NULL AND revision>0))
);
CREATE INDEX oauth_authorizations_expiry ON oauth_authorizations(expires_at);
`);
  }
  async down(runner: QueryRunner) {
    await runner.query(`
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM credentials WHERE oauth IS NOT NULL AND revoked_at IS NULL) THEN
 RAISE EXCEPTION 'Disconnect OAuth credentials before rollback';
 END IF;
END $$;
DROP TABLE oauth_authorizations;
ALTER TABLE credentials DROP COLUMN oauth;
`);
  }
}
