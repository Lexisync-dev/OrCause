import { CredentialVault } from "@workflow/credentials";
import { LOCAL_WORKSPACE_ID } from "@workflow/database";
import type { DataSource } from "typeorm";
import { admitEvent } from "./admission";
import type { SignedDelivery } from "./contracts";
import { authenticateDelivery } from "./ingress";
import { pollDue } from "./polling";
import { integrationTriggers } from "./registry";

export class IntegrationTriggers {
  private readonly vault: CredentialVault;
  constructor(
    private readonly db: DataSource,
    private readonly registry = integrationTriggers,
  ) {
    this.vault = new CredentialVault(db, LOCAL_WORKSPACE_ID);
  }
  pollDue() {
    return pollDue(this.db, this.registry, admitEvent);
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
