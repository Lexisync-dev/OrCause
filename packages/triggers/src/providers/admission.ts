import { isDeepStrictEqual } from "node:util";
import {
  IntegrationEventEntity,
  type TriggerSubscriptionEntity,
  WorkflowRunEntity,
} from "@workflow/database";
import type { EntityManager } from "typeorm";
import { eventInput, TriggerError } from "../event";
import {
  isDatabaseProvider,
  type ProviderEvent,
  validateEvent,
} from "./contracts";

// Caller holds the workflow and subscription locks for this transaction.
// The identity survives both subscription replacement and version changes.
export async function admitEvent(
  manager: EntityManager,
  sub: TriggerSubscriptionEntity,
  versionId: string,
  delivery: ProviderEvent,
) {
  const event = validateEvent(delivery);
  if (event.type !== sub.event)
    throw new TriggerError(400, "Unexpected integration event.");
  const input = eventInput(
    {
      method: "POST",
      secret: "",
      eventId: event.id,
      requestId: "",
      query: {},
      json: true,
      body: { provider: sub.provider, type: event.type, data: event.body },
    },
    false,
  );
  const key = {
    triggerId: sub.triggerId,
    provider: sub.provider,
    eventId: event.id,
  };
  const prior = await manager.findOneBy(IntegrationEventEntity, key);
  if (prior) {
    // A reactivated scan can see different column values at a previously admitted key.
    if (
      sub.mode === "stream" ||
      (isDatabaseProvider(sub.provider) && sub.mode === "poll")
    )
      return { runId: prior.runId, duplicate: true };
    const run = await manager.findOneOrFail(WorkflowRunEntity, {
      where: { id: prior.runId },
      select: { input: true },
    });
    if (!isDeepStrictEqual(run.input, input))
      throw new TriggerError(409, "Event ID reused with different data.");
    return { runId: prior.runId, duplicate: true };
  }
  const run = await manager.save(
    manager.create(WorkflowRunEntity, { versionId, input, useRunInput: true }),
  );
  await manager.insert(IntegrationEventEntity, { ...key, runId: run.id });
  sub.lastReceivedAt = new Date();
  return { runId: run.id, duplicate: false };
}
