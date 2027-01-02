import { randomUUID } from "node:crypto";
import { supportsGoogleAction } from "@workflow/contracts";
import {
  CredentialEntity,
  LOCAL_WORKSPACE_ID,
  TriggerSubscriptionEntity,
} from "@workflow/database";
import { googlePollers, isGooglePoller } from "@workflow/node-definitions";
import {
  type DataSource,
  type EntityManager,
  IsNull,
  LessThanOrEqual,
} from "typeorm";

import {
  isDatabaseProvider,
  type PollPage,
  type ProviderEvent,
  StreamCheckpointError,
  validateEvent,
} from "./contracts";
import { lockSubscription } from "./ingress";
import type { TriggerRegistry } from "./registry";

async function requirePollCredential(
  manager: EntityManager,
  provider: string,
  id: string,
) {
  const credential = await manager.findOne(CredentialEntity, {
    select: { id: true, revision: true, kind: true, oauth: true },
    lock: manager.queryRunner?.isTransactionActive
      ? { mode: "pessimistic_read" }
      : undefined,
    where: {
      workspaceId: LOCAL_WORKSPACE_ID,
      id,
      kind: isGooglePoller(provider)
        ? "googleOAuth"
        : isDatabaseProvider(provider)
          ? provider
          : provider === "github"
            ? "githubPat"
            : "webhook",
      revokedAt: IsNull(),
    },
  });
  if (
    !credential ||
    (isGooglePoller(provider) &&
      !supportsGoogleAction(credential, googlePollers[provider].kind))
  )
    throw Error("Inactive subscription credential.");
  return credential.revision;
}

type Admit = (
  manager: EntityManager,
  sub: TriggerSubscriptionEntity,
  versionId: string,
  event: ProviderEvent,
) => Promise<unknown>;
export function validatePage(page: PollPage) {
  if (
    (page.hasMore !== undefined && typeof page.hasMore !== "boolean") ||
    typeof page.cursor !== "string" ||
    page.cursor.length > 2048 ||
    !Array.isArray(page.events) ||
    page.events.length > 50
  )
    throw Error("Invalid poll page.");
  return {
    hasMore: page.hasMore === true,
    cursor: page.cursor,
    events: page.events.map(validateEvent),
  };
}
export function retryDelay(failures: number) {
  return Math.min(3600000, 15000 * 2 ** Math.min(failures, 8));
}

export function pollRetryMs(failures: number, seconds?: string) {
  const interval = Number(seconds) * 1000;
  return Math.max(
    retryDelay(failures),
    Number.isSafeInteger(interval) && interval >= 10000 && interval <= 86400000
      ? interval
      : 0,
  );
}

// Claim briefly under lock, then perform all provider I/O outside the transaction.
async function pollOne(
  db: DataSource,
  registry: TriggerRegistry,
  admit: Admit,
  id: string,
  stop?: AbortSignal,
) {
  const lease = randomUUID();
  const claim = await db.transaction(async (manager) => {
    const { sub, versionId, credentialId, config } = await lockSubscription(
      manager,
      id,
    );
    if (!sub.nextAt || sub.nextAt.getTime() > Date.now()) return;
    sub.lease = lease;
    sub.nextAt = new Date(Date.now() + 30000);
    await manager.save(sub);
    return {
      sub,
      versionId,
      credentialId,
      google: isGooglePoller(sub.provider)
        ? (config as Record<string, string>)
        : undefined,
      database: isDatabaseProvider(sub.provider)
        ? (config as Record<string, string>)
        : undefined,
      repository:
        typeof config.repository === "string" ? config.repository : undefined,
    };
  });
  if (!claim) return;
  const { sub, versionId } = claim;
  let settle: PollPage["settle"];
  let committed = false;
  try {
    const revision = await requirePollCredential(
      db.manager,
      sub.provider,
      claim.credentialId,
    );
    if (
      sub.mode === "webhook" ||
      ((claim.google ||
        sub.provider === "github" ||
        isDatabaseProvider(sub.provider)) &&
        sub.sourceId !== claim.credentialId)
    )
      throw Error("Invalid polling source.");
    const adapter = registry.resolve(sub);
    if (adapter.mode !== sub.mode) throw Error("Mismatched delivery mode.");
    const timeout = AbortSignal.timeout(10000);
    const signal = stop ? AbortSignal.any([stop, timeout]) : timeout;
    signal.throwIfAborted();
    const context = {
      subscriptionId: id,
      credentialId: claim.credentialId,
      google: claim.google,
      repository: claim.repository,
      event: sub.event,
      signal,
    };
    if (adapter.mode === "stream" && (!sub.cursor || !claim.database))
      throw new StreamCheckpointError();
    const raw = await Promise.race([
      adapter.mode === "stream"
        ? adapter.read({
            ...context,
            cursor: sub.cursor as string,
            config: claim.database as Record<string, string>,
          })
        : adapter.poll({
            ...context,
            ...(claim.database ? { [sub.provider]: claim.database } : {}),
            event: sub.event,
            cursor: sub.cursor,
            signal,
          }),
      new Promise<never>((_, reject) =>
        signal.addEventListener("abort", () => reject(Error("Poll timeout.")), {
          once: true,
        }),
      ),
    ]);
    settle = raw.settle;
    const page = validatePage(raw);
    if (adapter.mode === "stream" && !page.cursor)
      throw new StreamCheckpointError();
    if (
      (claim.google || claim.database) &&
      page.events.some((e) => e.type !== sub.event)
    )
      throw Error("Unexpected database event.");
    if (
      (page.hasMore ||
        ((claim.google || claim.database) && page.events.length)) &&
      page.cursor === sub.cursor
    )
      throw Error("Polling cursor did not advance.");
    committed = !!(await db.transaction(async (manager) => {
      const current = await lockSubscription(manager, id);
      const row = current.sub;
      if (
        row.lease !== lease ||
        current.credentialId !== claim.credentialId ||
        row.sourceId !== sub.sourceId ||
        current.versionId !== versionId ||
        !row.nextAt ||
        row.nextAt.getTime() <= Date.now()
      )
        return;
      if (
        revision !==
        (await requirePollCredential(
          manager,
          row.provider,
          current.credentialId,
        ))
      )
        throw Error("Polling credential changed.");
      for (const event of page.events)
        if (event.type === row.event)
          await admit(manager, row, versionId, event);
      row.cursor = page.cursor;
      row.lastCheckedAt = new Date();
      // A backlog can use the SDK minimum interval while yielding to other subscriptions.
      row.nextAt = new Date(
        Date.now() +
          (adapter.mode === "stream"
            ? 0
            : page.hasMore
              ? 10000
              : claim.database
                ? Number(claim.database.interval) * 1000
                : adapter.intervalMs),
      );
      row.failures = 0;
      row.lease = null;
      await manager.save(row);
      return true;
    }));
  } catch (error) {
    await db.manager.update(
      TriggerSubscriptionEntity,
      { id, lease },
      {
        lease: null,
        lastCheckedAt: new Date(),
        failures: sub.failures + 1,
        nextAt:
          sub.mode === "stream" && error instanceof StreamCheckpointError
            ? null
            : new Date(
                Date.now() +
                  pollRetryMs(sub.failures, claim.database?.interval),
              ),
      },
    );
    throw Error("Integration poll failed.");
  } finally {
    // A broker delivery remains unacknowledged until the admission transaction commits.
    if (settle) await settle(committed);
  }
}

export async function pollDue(
  db: DataSource,
  registry: TriggerRegistry,
  admit: Admit,
  stop?: AbortSignal,
) {
  const rows = await db.manager.find(TriggerSubscriptionEntity, {
    where: { nextAt: LessThanOrEqual(new Date()) },
    select: { id: true },
    order: { nextAt: "ASC" },
    take: 5,
  });
  const results = await Promise.allSettled(
    rows.map(({ id }) => pollOne(db, registry, admit, id, stop)),
  );
  if (results.some((r) => r.status === "rejected"))
    throw Error("One or more integration polls failed.");
}
