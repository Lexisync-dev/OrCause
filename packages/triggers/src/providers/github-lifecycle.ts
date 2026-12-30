import { randomUUID } from "node:crypto";
import { createHookKey } from "@workflow/credentials";
import {
  CredentialEntity,
  LOCAL_WORKSPACE_ID,
  TriggerSubscriptionEntity,
} from "@workflow/database";
import { validateGithubTrigger } from "@workflow/node-definitions";
import { type EntityManager, IsNull } from "typeorm";
import { WebhookError } from "../event";
export function githubReady(base: string) {
  if (!base.startsWith("https://")) return false;
  const { hostname } = new URL(base);
  return !["localhost", "127.0.0.1", "[::1]"].includes(hostname);
}
export async function registerGithub(
  manager: EntityManager,
  triggerId: string,
  base: string,
  config: Record<string, string>,
) {
  if (!githubReady(base))
    throw new WebhookError(
      400,
      "Set WORKFLOW_WEBHOOK_BASE_URL to a public HTTPS endpoint.",
    );
  validateGithubTrigger(config);
  const { credentialId, repository, event } = config;
  if (
    !process.env.WORKFLOW_CREDENTIAL_KEYS ||
    !(await manager.existsBy(CredentialEntity, {
      id: credentialId,
      kind: "githubPat",
      workspaceId: LOCAL_WORKSPACE_ID,
      revokedAt: IsNull(),
    }))
  )
    throw new WebhookError(400, "Choose an active GitHub connection.");
  const id = randomUUID();
  const { keyId, ciphertext } = createHookKey(id);
  await manager.insert(TriggerSubscriptionEntity, {
    id,
    triggerId,
    provider: "github",
    event,
    mode: "webhook",
  });
  await manager.query(
    `INSERT INTO github_hooks(id,trigger_id,credential_id,repository,event,callback,key_id,ciphertext)
 VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [
      id,
      triggerId,
      credentialId,
      repository,
      event,
      `${base}/webhooks/github/${id}`,
      keyId,
      ciphertext,
    ],
  );
}
export async function githubStatus(manager: EntityManager, triggerId: string) {
  const rows = await manager.query(
    `SELECT repository,event,remote_id,failures,checked_at,next_at,removing FROM github_hooks WHERE trigger_id=$1`,
    [triggerId],
  );
  const hook = rows.find((row: { removing: boolean }) => !row.removing);
  return {
    githubCleanup: rows.length - (hook ? 1 : 0),
    github: hook
      ? {
          repository: hook.repository,
          event: hook.event,
          failures: hook.failures,
          state: hook.failures
            ? ("retrying" as const)
            : hook.remote_id
              ? ("active" as const)
              : ("registering" as const),
          nextAt: hook.next_at.toISOString(),
          checkedAt: hook.checked_at?.toISOString() ?? null,
        }
      : undefined,
  };
}
