import { CredentialEntity } from "@workflow/database";
import {
  configuration,
  needsRefresh,
  OAuthError,
  refresh,
  servicesFor,
  type Tokens,
} from "@workflow/oauth";
import { type DataSource, IsNull } from "typeorm";
import type { Keyring } from "./keyring";

type Grant = NonNullable<CredentialEntity["oauth"]>;
export function sealGrant(
  keys: Keyring,
  row: Pick<CredentialEntity, "id" | "kind" | "workspaceId" | "revision">,
  identity: Pick<Grant, "provider" | "account" | "subject">,
  tokens: Tokens,
) {
  const oauth: Grant = {
    ...identity,
    scopes: tokens.scopes,
    expiresAt: tokens.expiresAt,
    refreshable: !!tokens.refresh,
  };
  const encoded = JSON.stringify(tokens);
  if (Buffer.byteLength(encoded) > 4096) throw new OAuthError();
  return { oauth, ...keys.seal({ ...row, oauth }, encoded) };
}
export async function accessToken(
  db: DataSource,
  keys: Keyring,
  row: CredentialEntity,
) {
  const secret = keys.open(row);
  if (!row.oauth) return secret;
  const grant = JSON.parse(secret) as Tokens;
  if (!needsRefresh(grant)) return grant.access;
  return db.transaction(async (manager) => {
    const repo = manager.getRepository(CredentialEntity);
    const current = await repo
      .createQueryBuilder("c")
      .addSelect(["c.keyId", "c.ciphertext"])
      .where({
        id: row.id,
        workspaceId: row.workspaceId,
        kind: row.kind,
        revision: row.revision,
        revokedAt: IsNull(),
      })
      .setLock("pessimistic_write")
      .getOne();
    if (!current?.oauth) throw new OAuthError();
    const latest = JSON.parse(keys.open(current)) as Tokens;
    if (!needsRefresh(latest)) return latest.access;
    const tokens = await refresh(
      configuration(
        current.oauth.provider,
        process.env,
        servicesFor(current.oauth.scopes),
      ),
      latest,
    );
    await repo.update(
      current.id,
      sealGrant(keys, current, current.oauth, tokens),
    );
    return tokens.access;
  });
}
