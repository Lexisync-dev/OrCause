import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import type { WebhookAction, WebhookStatus } from "@workflow/contracts";
import { supportsGoogleAction } from "@workflow/contracts";
import { CredentialVault } from "@workflow/credentials";
import {
  CredentialEntity,
  findWorkflow,
  LOCAL_WORKSPACE_ID,
  latestVersion,
  TriggerSubscriptionEntity,
  WorkflowErrorHandlerEntity,
  WorkflowNodeEntity,
  WorkflowRunEntity,
  WorkflowScheduleEntity,
  WorkflowTriggerEntity,
  WorkflowTriggerEventEntity,
  WorkflowVersionEntity,
} from "@workflow/database";
import {
  googlePollers,
  isSourceProvider,
  object,
  validateMysqlTrigger,
  validatePostgresTrigger,
  validateSource,
  validCredentialId,
} from "@workflow/node-definitions";
import {
  type DataSource,
  type EntityManager,
  IsNull,
  LessThanOrEqual,
  Not,
} from "typeorm";
import { type Delivery, eventInput, WebhookError } from "./event";
import { githubStatus, registerGithub } from "./providers/github-lifecycle";
import { watchSource } from "./providers/mongodb-stream";
import { notionInstallation } from "./providers/notion-events";
import { publicWebhookBase } from "./providers/public-base";
import {
  integrationTriggers,
  type TriggerRegistry,
} from "./providers/registry";
import { slackSource } from "./providers/slack-events";
import { receiveCallback } from "./webhook-callbacks";
import { WebhookReplies } from "./webhook-replies";

const cleared = {
  listenerId: null,
  listenerRevision: null,
  expiresAt: null,
  sample: null,
};
const missing = () => new WebhookError(404, "Webhook not found.");
const stale = () =>
  new WebhookError(
    409,
    "Workflow or webhook changed. Refresh before trying again.",
  );

export async function requireWebhookCredential(
  manager: EntityManager,
  workspaceId: string,
  id: unknown,
) {
  if (
    !process.env.WORKFLOW_CREDENTIAL_KEYS ||
    !validCredentialId(id) ||
    !(await manager.existsBy(CredentialEntity, {
      workspaceId,
      id: String(id),
      kind: "webhook",
      revokedAt: IsNull(),
    }))
  )
    throw new WebhookError(400, "Select an active webhook secret.");
}

async function status(
  manager: EntityManager,
  row: WorkflowTriggerEntity | null,
  revision: number,
  base: string,
  registry: TriggerRegistry,
): Promise<WebhookStatus> {
  const activeVersionId = row?.activeVersionId ?? null;
  const active = activeVersionId
    ? await manager.findOneBy(WorkflowVersionEntity, { id: activeVersionId })
    : null;
  const listener =
    row?.listenerRevision === revision &&
    row.expiresAt &&
    row.expiresAt.getTime() > Date.now()
      ? row
      : null;
  const sub = row
    ? await manager.findOneBy(TriggerSubscriptionEntity, { triggerId: row.id })
    : null;
  return {
    githubReady: publicWebhookBase(base),
    notionEventsUrl:
      notionInstallation() && publicWebhookBase(base)
        ? `${base}/webhooks/notion`
        : null,
    notionBound:
      sub?.provider === "notion" &&
      sub.sourceId === notionInstallation()?.sourceId,
    slackEventsUrl:
      slackSource() && publicWebhookBase(base)
        ? `${base}/webhooks/slack/events`
        : null,
    slackBound: sub?.provider === "slack" && sub.sourceId === slackSource(),
    ...(row ? await githubStatus(manager, row.id) : {}),
    integrations: registry.list(),
    subscription: sub
      ? {
          provider: sub.provider,
          event: sub.event,
          mode: sub.mode,
          failures: sub.failures,
          nextAt: sub.nextAt?.toISOString() ?? null,
          lastCheckedAt: sub.lastCheckedAt?.toISOString() ?? null,
          lastReceivedAt: sub.lastReceivedAt?.toISOString() ?? null,
        }
      : undefined,
    liveUrl: sub
      ? sub.mode !== "webhook" ||
        sub.provider === "github" ||
        sub.provider === "notion" ||
        sub.provider === "slack"
        ? null
        : `${base}/webhooks/integration/${sub.id}`
      : row
        ? `${base}/webhooks/live/${row.id}`
        : null,
    activeVersionId,
    activeVersionNo: active?.versionNo ?? null,
    testUrl: listener?.listenerId
      ? `${base}/webhooks/test/${listener.listenerId}`
      : null,
    expiresAt: listener?.expiresAt?.toISOString() ?? null,
    sample: (listener?.sample as WebhookStatus["sample"]) ?? null,
  };
}

export class Webhooks {
  private readonly vault: CredentialVault;
  readonly replies: WebhookReplies;
  constructor(
    private readonly db: DataSource,
    private readonly base: string,
    private readonly registry: TriggerRegistry = integrationTriggers,
  ) {
    this.replies = new WebhookReplies(db);
    this.vault = new CredentialVault(db, LOCAL_WORKSPACE_ID);
  }
  async status(workflowId: string) {
    const manager = this.db.manager;
    const workflow = await findWorkflow(manager, workflowId, false);
    if (!workflow) throw missing();
    return status(
      manager,
      await manager.findOneBy(WorkflowTriggerEntity, { workflowId }),
      workflow.revision,
      this.base,
      this.registry,
    );
  }
  // Establish the baseline before taking any locks. Recheck the pinned
  // version and credential revision in the activation transaction.
  private async streamBaseline(workflowId: string, request: WebhookAction) {
    const provider = request.source ?? "mongodb";
    if (
      (request.source && request.mongodb) ||
      request.action !== "activate" ||
      request.activeVersionId ||
      request.google ||
      request.integration ||
      request.github ||
      request.notion ||
      request.slack ||
      request.postgres ||
      request.mysql
    )
      throw new WebhookError(400, "Choose only one stream provider.");
    const manager = this.db.manager;
    const workflow = await findWorkflow(manager, workflowId, false);
    if (!workflow) throw missing();
    if (workflow.revision !== request.revision) throw stale();
    const version = await latestVersion(manager, workflowId, false);
    if (!version.publishedAt)
      throw new WebhookError(409, "Publish before activating.");
    const node = await manager.findOneBy(WorkflowNodeEntity, {
      versionId: version.id,
      kind: `${provider}Trigger`,
    });
    if (!node) throw new WebhookError(400, "Add the matching stream trigger.");
    const config = node.config as Record<string, string>;
    const credential = await manager.findOneBy(CredentialEntity, {
      workspaceId: workflow.workspaceId,
      id: config.credentialId,
      kind: provider,
      revokedAt: IsNull(),
    });
    if (!credential)
      throw new WebhookError(400, "Choose an active stream connection.");
    try {
      if (isSourceProvider(provider))
        validateSource(`${provider}Trigger`, config);
      const { cursor } = isSourceProvider(provider)
        ? await this.vault.source(provider, credential.id, {
            subscriptionId: "",
            config,
            cursor: null,
            signal: AbortSignal.timeout(10000),
          })
        : await this.vault.mongodbStream(
            credential.id,
            watchSource(config),
            null,
            AbortSignal.timeout(10000),
          );
      return { cursor, versionId: version.id, revision: credential.revision };
    } catch {
      throw new WebhookError(
        400,
        request.source
          ? "Cannot open source. Check connection, name and permissions."
          : "Cannot open MongoDB Change Stream. Check replica set, target and read/changeStream privileges.",
      );
    }
  }
  async change(workflowId: string, request: WebhookAction) {
    const baseline =
      request.source || request.mongodb
        ? await this.streamBaseline(workflowId, request)
        : undefined;
    return this.db.transaction(async (manager) => {
      const workflow = await findWorkflow(manager, workflowId, true);
      if (!workflow) throw missing();
      if (workflow.revision !== request.revision) throw stale();
      const existing = await manager.findOneBy(WorkflowTriggerEntity, {
        workflowId,
      });
      if ((existing?.activeVersionId ?? null) !== request.activeVersionId)
        throw stale();
      const row =
        existing ??
        manager.create(WorkflowTriggerEntity, {
          workflowId,
          activeVersionId: null,
          ...cleared,
        });
      const selection = request.integration;
      if (
        request.google &&
        (request.action !== "activate" ||
          request.activeVersionId ||
          selection ||
          request.source ||
          request.mongodb ||
          request.mysql ||
          request.postgres ||
          request.slack ||
          request.notion ||
          request.github)
      )
        throw new WebhookError(
          400,
          "Activate only one Google polling source at a time.",
        );
      const database = request.source
        ? request.source
        : request.mongodb
          ? "mongodb"
          : request.mysql
            ? "mysql"
            : request.postgres
              ? "postgres"
              : undefined;
      if (
        database &&
        ((request.mysql && request.postgres) ||
          request.action !== "activate" ||
          request.activeVersionId ||
          selection ||
          request.notion ||
          request.slack ||
          request.github)
      )
        throw new WebhookError(
          400,
          "Deactivate before enabling database triggers and choose one provider.",
        );
      if (
        (request.slack || request.notion) &&
        ((request.slack && request.notion) ||
          selection ||
          request.github ||
          request.action !== "activate" ||
          request.activeVersionId)
      )
        throw new WebhookError(
          400,
          "Deactivate the current version before enabling a signed trigger.",
        );
      if (request.github && (selection || request.action !== "activate"))
        throw new WebhookError(400, "Use GitHub only for activation.");
      if (selection && request.action !== "activate")
        throw new WebhookError(400, "Choose a provider only for activation.");
      const adapter = selection ? this.registry.resolve(selection) : null;
      if (adapter?.mode === "stream")
        throw new WebhookError(
          400,
          "Activate streams through their dedicated trigger.",
        );
      const current = existing
        ? await manager.findOneBy(TriggerSubscriptionEntity, {
            triggerId: existing.id,
          })
        : null;
      if (
        request.action === "activate" &&
        row.activeVersionId &&
        (current?.provider !== selection?.provider ||
          current?.event !== selection?.event)
      )
        throw new WebhookError(
          409,
          "Deactivate before changing delivery mode or event.",
        );
      if (request.action === "deactivate") {
        if (current?.provider === "github" && current.mode === "webhook") {
          // A registration in flight retains its lease. Its completion must schedule deletion.
          await manager.query(
            "UPDATE github_hooks SET removing=true, failures=0, next_at=CASE WHEN lease IS NULL THEN now() ELSE next_at END WHERE id=$1",
            [current.id],
          );
        }
        if (current)
          await manager.delete(TriggerSubscriptionEntity, { id: current.id });
        row.activeVersionId = null;
      } else if (request.action === "stop") Object.assign(row, cleared);
      else {
        const version = await latestVersion(manager, workflowId, true);
        const node = await manager.findOneBy(WorkflowNodeEntity, {
          versionId: version.id,
          kind: request.google
            ? googlePollers[request.google].kind
            : request.source
              ? `${request.source}Trigger`
              : request.mongodb
                ? "mongodbTrigger"
                : request.mysql
                  ? "mysqlTrigger"
                  : request.postgres
                    ? "postgresTrigger"
                    : request.notion
                      ? "notionTrigger"
                      : request.slack
                        ? "slackTrigger"
                        : request.github
                          ? "githubTrigger"
                          : "webhook",
        });
        if (!node)
          throw new WebhookError(
            400,
            "Add a webhook trigger before continuing.",
          );
        if (
          !request.google &&
          !database &&
          !request.github &&
          !request.slack &&
          !request.notion
        )
          await requireWebhookCredential(
            manager,
            workflow.workspaceId,
            node.config.credentialId,
          );
        if (request.action === "activate") {
          if (
            await manager.existsBy(WorkflowErrorHandlerEntity, { workflowId })
          )
            throw new WebhookError(409, "Deactivate the error trigger first.");
          if (!version.publishedAt)
            throw new WebhookError(409, "Publish before activating.");
          if (
            await manager.existsBy(WorkflowScheduleEntity, {
              workflowId,
              activeVersionId: Not(IsNull()),
            })
          )
            throw new WebhookError(409, "Deactivate the schedule first.");
          if (
            adapter &&
            (node.config.method !== "POST" ||
              (await manager.existsBy(WorkflowNodeEntity, {
                versionId: version.id,
                kind: "respondToWebhook",
              })))
          )
            throw new WebhookError(
              400,
              "Use a POST webhook without Respond to Webhook for integrations.",
            );
          if (current?.mode === "poll" && row.activeVersionId !== version.id)
            await manager.update(
              TriggerSubscriptionEntity,
              { id: current.id },
              { lease: null, nextAt: new Date() },
            );
          row.activeVersionId = version.id;
          if (request.google) {
            const sourceId = String(node.config.credentialId);
            const credential = await manager.findOne(CredentialEntity, {
              where: {
                id: sourceId,
                workspaceId: workflow.workspaceId,
                revokedAt: IsNull(),
              },
              lock: { mode: "pessimistic_read" },
            });
            const descriptor = googlePollers[request.google];
            if (
              !credential ||
              !supportsGoogleAction(credential, descriptor.kind) ||
              !Object.hasOwn(descriptor.events, String(node.config.event))
            )
              throw new WebhookError(400, "Check Google connection and event.");
            Object.assign(row, cleared);
            await manager.save(row);
            await manager.insert(TriggerSubscriptionEntity, {
              triggerId: row.id,
              provider: request.google,
              mode: "poll",
              sourceId,
              event: String(node.config.event),
              nextAt: new Date(),
            });
            return status(
              manager,
              row,
              workflow.revision,
              this.base,
              this.registry,
            );
          }
          if (database) {
            const config = node.config as Record<string, string>;
            if (database === "mongodb" || isSourceProvider(database)) {
              if (
                !baseline ||
                version.id !== baseline.versionId ||
                !(await manager.findOne(CredentialEntity, {
                  where: {
                    workspaceId: workflow.workspaceId,
                    id: config.credentialId,
                    revision: baseline.revision,
                    kind: database,
                    revokedAt: IsNull(),
                  },
                  lock: { mode: "pessimistic_read" },
                }))
              )
                throw stale();
            } else {
              (database === "mysql"
                ? validateMysqlTrigger
                : validatePostgresTrigger)(config);
              if (
                !process.env.WORKFLOW_CREDENTIAL_KEYS ||
                !(await manager.existsBy(CredentialEntity, {
                  workspaceId: workflow.workspaceId,
                  kind: database,
                  id: config.credentialId,
                  revokedAt: IsNull(),
                }))
              )
                throw new WebhookError(
                  400,
                  database === "mysql"
                    ? "Choose an active MySQL connection."
                    : "Choose an active PostgreSQL connection.",
                );
            }
            if (database === "telegram" && baseline) {
              // A bot owns a single update queue even across credential aliases.
              const bot = baseline.cursor.split(":")[0];
              await manager.query(
                "SELECT pg_advisory_xact_lock(hashtextextended($1, 0))",
                ["telegram:" + bot],
              );
              const [other] = await manager.query(
                "SELECT 1 FROM trigger_subscriptions WHERE provider='telegram' AND split_part(cursor, ':', 1)=$1 LIMIT 1",
                [bot],
              );
              if (other)
                throw new WebhookError(
                  409,
                  "This Telegram bot already has an active trigger.",
                );
            }
            Object.assign(row, cleared);
            await manager.save(row);
            await manager.insert(TriggerSubscriptionEntity, {
              triggerId: row.id,
              sourceId: config.credentialId,
              provider: database,
              event: config.event,
              mode: baseline ? "stream" : "poll",
              cursor: baseline?.cursor ?? null,
              nextAt: new Date(),
            });
            return status(
              manager,
              row,
              workflow.revision,
              this.base,
              this.registry,
            );
          }
          if (request.slack || request.notion) {
            const sourceId = request.notion
              ? notionInstallation()?.sourceId
              : slackSource();
            if (!sourceId || !publicWebhookBase(this.base))
              throw new WebhookError(
                400,
                request.notion
                  ? "Configure Notion and a public HTTPS callback."
                  : "Configure Slack Events and a public HTTPS callback.",
              );
            Object.assign(row, cleared);
            await manager.save(row);
            await manager.insert(TriggerSubscriptionEntity, {
              triggerId: row.id,
              provider: request.notion ? "notion" : "slack",
              sourceId,
              mode: "webhook",
              event: String(node.config.event),
            });
            return status(
              manager,
              row,
              workflow.revision,
              this.base,
              this.registry,
            );
          }
          if (request.github) {
            if (current || request.activeVersionId)
              throw new WebhookError(
                409,
                "Deactivate before registering GitHub.",
              );
            Object.assign(row, cleared);
            await manager.save(row);
            await registerGithub(
              manager,
              row.id,
              this.base,
              node.config as Record<string, string>,
            );
            return status(
              manager,
              row,
              workflow.revision,
              this.base,
              this.registry,
            );
          }
        } else {
          Object.assign(row, {
            listenerId: randomUUID(),
            listenerRevision: workflow.revision,
            expiresAt: new Date(Date.now() + 300000),
            sample: null,
          });
        }
      }
      await manager.save(row);
      if (adapter && selection && !current)
        await manager.insert(TriggerSubscriptionEntity, {
          triggerId: row.id,
          ...selection,
          mode: adapter.mode,
          nextAt: adapter.mode === "poll" ? new Date() : null,
        });
      return status(manager, row, workflow.revision, this.base, this.registry);
    });
  }
  clearExpired() {
    return this.db
      .getRepository(WorkflowTriggerEntity)
      .update({ expiresAt: LessThanOrEqual(new Date()) }, cleared);
  }
  resume(id: string, delivery: Delivery) {
    return receiveCallback(this.db, this.vault, id, delivery);
  }
  async receive(id: string, test: boolean, delivery: Delivery) {
    if (
      !delivery.secret ||
      delivery.secret.length < 32 ||
      delivery.secret.length > 4096
    )
      throw new WebhookError(401, "Webhook authentication failed.");
    return this.db.transaction(async (manager) => {
      const where = test ? { listenerId: id } : { id };
      const initial = await manager.findOneBy(WorkflowTriggerEntity, where);
      if (!initial) throw missing();
      // Use the workflow lock for saves, activation and delivery. Recheck after waiting.
      const workflow = await findWorkflow(manager, initial.workflowId, true);
      if (!workflow) throw missing();
      const row = await manager.findOne(WorkflowTriggerEntity, {
        where,
        lock: { mode: "pessimistic_write" },
      });
      if (
        !row ||
        (!test &&
          (await manager.existsBy(TriggerSubscriptionEntity, {
            triggerId: row.id,
          })))
      )
        throw missing();
      if (
        test &&
        (row.listenerRevision !== workflow.revision ||
          !row.expiresAt ||
          row.expiresAt.getTime() <= Date.now() ||
          row.sample)
      )
        throw missing();
      const versionId = test
        ? (await latestVersion(manager, workflow.id, false)).id
        : row.activeVersionId;
      if (!versionId) throw missing();
      const node = await manager.findOneBy(WorkflowNodeEntity, {
        versionId,
        kind: "webhook",
      });
      if (!node || node.config.method !== delivery.method) throw missing();
      if (
        !(await this.vault.verifyWebhook(
          manager,
          String(node.config.credentialId),
          delivery.secret,
        ))
      )
        throw new WebhookError(401, "Webhook authentication failed.");
      const input = eventInput(delivery, test);
      if (test) {
        row.sample = input;
        await manager.save(row);
        return { test: true as const };
      }
      const responder = await manager.findOne(WorkflowNodeEntity, {
        where: { versionId, kind: "respondToWebhook" },
        select: { nodeKey: true },
      });
      const key = { triggerId: row.id, eventId: delivery.eventId };
      const prior = await manager.findOneBy(WorkflowTriggerEventEntity, key);
      if (prior) {
        const run = await manager.findOneByOrFail(WorkflowRunEntity, {
          id: prior.runId,
        });
        // A retry can have a new request ID. The first delivery's headers remain in history.
        if (
          !object(run.input) ||
          !isDeepStrictEqual({ ...run.input, headers: input.headers }, input)
        )
          throw new WebhookError(
            409,
            "Event ID already used with different input.",
          );
        return {
          test: false as const,
          runId: run.id,
          queued: run.status === "queued",
          duplicate: true,
          // A newly activated credential must never expose a previous version’s output.
          responseNode:
            run.versionId === versionId ? responder?.nodeKey : undefined,
        };
      }
      const run = await manager.save(
        manager.create(WorkflowRunEntity, {
          versionId,
          input,
          useRunInput: true,
        }),
      );
      await manager.insert(WorkflowTriggerEventEntity, {
        ...key,
        runId: run.id,
      });
      return {
        test: false as const,
        runId: run.id,
        queued: true,
        duplicate: false,
        responseNode: responder?.nodeKey,
      };
    });
  }
}
