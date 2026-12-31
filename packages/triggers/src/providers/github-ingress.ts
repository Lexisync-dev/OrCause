import { verifyGithubHook } from "@workflow/credentials";
import type { EntityManager } from "typeorm";
import { TriggerError } from "../event";
import { admitEvent } from "./admission";
import { type GithubDelivery, githubEvent } from "./github-event";
import { lockSubscription } from "./ingress";
export async function receiveGithub(
  manager: EntityManager,
  id: string,
  delivery: GithubDelivery,
) {
  const { sub, versionId, config, credentialId } = await lockSubscription(
    manager,
    id,
  );
  if (
    sub.mode !== "webhook" ||
    sub.provider !== "github" ||
    sub.event !== config.event
  )
    throw new TriggerError(404, "Subscription not found.");
  const [hook] = await manager.query(
    `SELECT h.id,h.key_id AS "keyId",h.ciphertext,h.remote_id
 FROM github_hooks h JOIN credentials c ON h.credential_id=c.id
 WHERE h.id=$1 AND h.trigger_id=$2 AND c.id=$3 AND h.repository=$4 AND NOT h.removing AND c.revoked_at IS NULL AND c.kind='githubPat' FOR SHARE OF c`,
    [id, sub.triggerId, credentialId, config.repository],
  );
  if (!hook) throw new TriggerError(404, "Subscription not found.");
  if (
    !verifyGithubHook(hook, delivery.raw, delivery.signature) ||
    (hook.remote_id && hook.remote_id !== delivery.hookId)
  )
    throw new TriggerError(401, "Invalid GitHub signature or hook.");
  const event = githubEvent(config as Record<string, string>, delivery);
  sub.lastCheckedAt = new Date();
  const result = event
    ? await admitEvent(manager, sub, versionId, event)
    : null;
  await manager.save(sub);
  return result;
}
