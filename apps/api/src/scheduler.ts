import "reflect-metadata";
import { setTimeout as delay } from "node:timers/promises";
import { executionConfig } from "@workflow/config";
import {
  databaseOptions,
  dispatchDueWaits,
  dispatchPendingChildren,
} from "@workflow/database";
import { createLogger } from "@workflow/logger";
import { RunPublisher } from "@workflow/queue";
import { createRedisLimiter } from "@workflow/rate-limiter";
import {
  ErrorTriggers,
  IntegrationTriggers,
  Schedules,
} from "@workflow/triggers";
import { DataSource } from "typeorm";
import { GithubHooksService } from "./modules/webhooks/github-hooks.service";
import { schedulerTriggers } from "./modules/webhooks/integration-poll.provider";

const log = createLogger("scheduler");
async function main() {
  const local = executionConfig().mode === "in-process";
  const db = await new DataSource({
    ...databaseOptions(),
    migrationsRun: false,
  }).initialize();
  const publisher = new RunPublisher();
  const limiter = local ? undefined : createRedisLimiter();
  const hooks = new GithubHooksService(db, limiter);
  let syncing: Promise<void> | undefined;
  const integrations = new IntegrationTriggers(
    db,
    schedulerTriggers(db, limiter),
  );
  let polling: Promise<void> | undefined;
  const schedules = new Schedules(db);
  const failures = new ErrorTriggers(db);
  const stop = new AbortController();
  for (const signal of ["SIGINT", "SIGTERM"] as const)
    process.once(signal, () => stop.abort());
  try {
    log.info("scheduler.started");
    while (!stop.signal.aborted) {
      syncing ??= hooks
        .syncDue()
        .catch(() => log.error("github.hook_failed"))
        .finally(() => {
          syncing = undefined;
        });
      polling ??= integrations
        .pollDue(stop.signal)
        .catch(() => {
          log.error("integration.poll_failed");
        })
        .finally(() => {
          polling = undefined;
        });
      await integrations
        .dispatchPending(async (id) => {
          if (!local) await publisher.dispatch(id);
        })
        .catch(() => log.error("integration.dispatch_failed"));
      if (!local)
        await dispatchPendingChildren(db, (id) => publisher.dispatch(id)).catch(
          () => log.error("sub_workflow.dispatch_failed"),
        );
      if (!local)
        await dispatchDueWaits(db, (id) => publisher.dispatch(id)).catch(() =>
          log.error("wait.dispatch_failed"),
        );
      if (!local)
        await failures
          .dispatchPending((id) => publisher.dispatch(id))
          .catch(() => log.error("error_trigger.dispatch_failed"));
      await schedules
        .admitDue()
        .catch(() => log.error("schedule.admission_failed"));
      await schedules
        .dispatchPending(async (id) => {
          if (!local) await publisher.dispatch(id);
        })
        .catch(() => log.error("schedule.dispatch_failed"));
      await delay(5000, undefined, { signal: stop.signal }).catch(() => {});
    }
  } finally {
    await Promise.all([polling, syncing]);
    limiter?.close();
    await Promise.all([publisher.close(), db.destroy()]);
  }
}
main().catch(() => {
  log.error("scheduler.stopped_unexpectedly");
  process.exitCode = 1;
});
