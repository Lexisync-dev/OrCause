import type { CredentialVault } from "@workflow/credentials";
import {
  findWorkflow,
  TriggerSubscriptionEntity,
  WorkflowNodeEntity,
  WorkflowTriggerEntity,
} from "@workflow/database";
import {
  googlePollers,
  isGooglePoller,
  isSourceProvider,
} from "@workflow/node-definitions";
import type { EntityManager } from "typeorm";
import { TriggerError } from "../event";
import type { SignedDelivery } from "./contracts";
import type { TriggerRegistry } from "./registry";

const missing = () => new TriggerError(404, "Subscription not found.");
// All activation changes acquire the workflow lock first. Reload the binding
// after acquiring it, since a delivery may race with deactivation.
export async function lockSubscription(manager: EntityManager, id: string) {
  const initial = await manager.findOneBy(TriggerSubscriptionEntity, { id });
  if (!initial) throw missing();
  const link = await manager.findOneByOrFail(WorkflowTriggerEntity, {
    id: initial.triggerId,
  });
  if (!(await findWorkflow(manager, link.workflowId, true))) throw missing();
  const trigger = await manager.findOneByOrFail(WorkflowTriggerEntity, {
    id: initial.triggerId,
  });
  const sub = await manager.findOne(TriggerSubscriptionEntity, {
    where: { id },
    lock: { mode: "pessimistic_write" },
  });
  if (!sub || !trigger.activeVersionId) throw missing();
  const versionId = trigger.activeVersionId;
  const node = await manager.findOneByOrFail(WorkflowNodeEntity, {
    versionId,
    kind: isGooglePoller(sub.provider)
      ? googlePollers[sub.provider].kind
      : isSourceProvider(sub.provider)
        ? `${sub.provider}Trigger`
        : sub.provider === "mongodb"
          ? "mongodbTrigger"
          : sub.provider === "mysql"
            ? "mysqlTrigger"
            : sub.provider === "postgres"
              ? "postgresTrigger"
              : sub.provider === "notion"
                ? "notionTrigger"
                : sub.provider === "slack"
                  ? "slackTrigger"
                  : sub.provider === "github"
                    ? "githubTrigger"
                    : "webhook",
  });
  return {
    sub,
    versionId,
    config: node.config,
    credentialId: String(node.config.credentialId),
  };
}
export async function authenticateDelivery(
  manager: EntityManager,
  vault: CredentialVault,
  registry: TriggerRegistry,
  id: string,
  delivery: SignedDelivery,
) {
  const { raw, signature, timestamp } = delivery;
  if (raw.length > 65536)
    throw new TriggerError(413, "Integration event too large.");
  const { sub, versionId, credentialId } = await lockSubscription(manager, id);
  if (
    sub.mode !== "webhook" ||
    sub.provider === "github" ||
    sub.provider === "notion" ||
    sub.provider === "slack"
  )
    throw missing();
  const adapter = registry.resolve(sub);
  if (adapter.mode !== "webhook" || sub.mode !== adapter.mode) throw missing();
  if (
    !(await vault.verifySignedDelivery(
      manager,
      credentialId,
      id,
      timestamp,
      raw,
      signature,
    ))
  )
    throw new TriggerError(401, "Invalid integration signature.");
  const event = adapter.decode(raw);
  return { sub, versionId, event: event.type === sub.event ? event : null };
}
