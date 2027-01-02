import { TriggerSubscriptionEntity } from "@workflow/database";
import type { DataSource } from "typeorm";
import { TriggerError } from "../event";
import { admitEvent } from "./admission";
import type { ProviderEvent } from "./contracts";
import { lockSubscription } from "./ingress";
export function fanOut(
  db: DataSource,
  provider: "slack" | "notion",
  sourceId: string,
  event: ProviderEvent,
  matches: (config: Record<string, unknown>) => boolean,
) {
  // Lock in stable order when multiple workflows subscribe to the same event.
  // Queue publication runs after commit on the scheduler, outside the provider's response deadline.
  return db.transaction(async (manager) => {
    await manager.query("SET LOCAL lock_timeout='1s'");
    const rows = await manager.find(TriggerSubscriptionEntity, {
      where: { provider, sourceId, event: event.type },
      select: { id: true },
      order: { id: "ASC" },
    });
    let accepted = 0,
      duplicates = 0;
    for (const { id } of rows) {
      const current = await lockSubscription(manager, id).catch((error) => {
        if (error instanceof TriggerError && error.status === 404) return null;
        throw error;
      });
      if (!current) continue;
      const { sub, config, versionId } = current;
      if (
        sub.provider !== provider ||
        sub.sourceId !== sourceId ||
        config.event !== event.type
      )
        continue;
      sub.lastCheckedAt = new Date();
      if (matches(config)) {
        const result = await admitEvent(manager, sub, versionId, event);
        if (result.duplicate) duplicates++;
        else accepted++;
      }
      await manager.save(sub);
    }
    return { accepted, duplicates };
  });
}
