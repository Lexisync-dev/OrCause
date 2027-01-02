import { CredentialVault } from "@workflow/credentials";
import {
  IntegrationEventEntity,
  LOCAL_WORKSPACE_ID,
  WorkflowRunEntity,
} from "@workflow/database";
import { type DataSource, IsNull } from "typeorm";
import { admitEvent } from "./admission";
import type { SignedDelivery } from "./contracts";
import { fanOut } from "./fan-out";
import type { GithubDelivery } from "./github-event";
import { receiveGithub } from "./github-ingress";
import { authenticateDelivery } from "./ingress";
import { matchesPage, notionEvent, verifyNotion } from "./notion-events";
import { captureNotionToken } from "./notion-setup";
import { pollDue } from "./polling";
import { integrationTriggers } from "./registry";
import { receiveSlack } from "./slack-ingress";

export class IntegrationTriggers {
  private readonly vault: CredentialVault;
  constructor(
    private readonly db: DataSource,
    private readonly registry = integrationTriggers,
  ) {
    this.vault = new CredentialVault(db, LOCAL_WORKSPACE_ID);
  }
  async dispatchPending(
    dispatch: (id: string) => Promise<void>,
    onlyRun?: string,
  ) {
    const pending = await this.db.manager.find(IntegrationEventEntity, {
      where: { dispatchedAt: IsNull(), ...(onlyRun ? { runId: onlyRun } : {}) },
      order: { createdAt: "ASC" },
      take: 100,
    });
    let failed = false;
    for (const { runId } of pending) {
      try {
        if (
          await this.db.manager.existsBy(WorkflowRunEntity, {
            id: runId,
            status: "queued",
          })
        )
          await dispatch(runId);
        await this.db.manager.update(
          IntegrationEventEntity,
          { runId, dispatchedAt: IsNull() },
          { dispatchedAt: new Date() },
        );
      } catch {
        failed = true;
        if (onlyRun) break;
      }
    }
    if (failed) throw Error("Integration dispatch pending.");
  }
  pollDue(stop?: AbortSignal) {
    return pollDue(this.db, this.registry, admitEvent, stop);
  }
  async receiveNotion(raw: Buffer, signature: string) {
    if (!signature) return captureNotionToken(raw);
    const { input, sourceId } = verifyNotion(raw, signature);
    const event = notionEvent(input);
    if (event)
      await fanOut(this.db, "notion", sourceId, event, (config) =>
        matchesPage(config.pageId, event.body.pageId),
      );
  }
  receiveSlack(delivery: SignedDelivery) {
    return receiveSlack(this.db, delivery);
  }
  receiveGithub(id: string, delivery: GithubDelivery) {
    return this.db.transaction((manager) =>
      receiveGithub(manager, id, delivery),
    );
  }
  receive(id: string, delivery: SignedDelivery) {
    return this.db.transaction(async (manager) => {
      const { sub, event, versionId } = await authenticateDelivery(
        manager,
        this.vault,
        this.registry,
        id,
        delivery,
      );
      sub.lastCheckedAt = new Date();
      const result = event
        ? await admitEvent(manager, sub, versionId, event)
        : null;
      await manager.save(sub);
      return result;
    });
  }
}
