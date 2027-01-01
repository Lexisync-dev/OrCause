import { CredentialVault, SourceLost } from "@workflow/credentials";
import { LOCAL_WORKSPACE_ID } from "@workflow/database";
import { pollGithubIssues } from "@workflow/integrations";
import { sourceTriggers } from "@workflow/node-definitions";
import { observe } from "@workflow/observability";
import {
  githubPolicy,
  type Limiter,
  quotaTransport,
} from "@workflow/rate-limiter";
import {
  pollMysql,
  pollPostgres,
  StreamCheckpointError,
  streamMongodb,
  type TriggerAdapter,
  TriggerRegistry,
} from "@workflow/triggers";
import type { DataSource } from "typeorm";

// Registered only by the scheduler. Generic webhook activation cannot select
// this adapter or supply a different credential or destination.
export function schedulerTriggers(
  db: DataSource,
  limiter?: Limiter,
  read = pollGithubIssues,
) {
  const vault = new CredentialVault(db, LOCAL_WORKSPACE_ID);
  const database = (
    id: "postgres" | "mysql",
    label: string,
    poll: typeof pollPostgres | typeof pollMysql,
  ): TriggerAdapter => ({
    id,
    label,
    mode: "poll",
    events: ["insert", "change"],
    intervalMs: 60000,
    poll: (ctx) =>
      observe(
        "integration.poll",
        { mode: id },
        async (span) => {
          span.setAttribute("workflow.trigger.provider", id);
          try {
            const page = await poll(vault, ctx);
            span.setAttribute("workflow.trigger.events", page.events.length);
            span.setAttribute("workflow.trigger.backlog", !!page.hasMore);
            return page;
          } catch {
            // Errors from the driver may contain hostnames, SQL or data.
            throw Error(`${label} poll failed.`);
          }
        },
        { failure: () => "failed" },
      ),
  });
  return new TriggerRegistry([
    ...Object.values(sourceTriggers).map(
      ({ provider, name, events }): TriggerAdapter => ({
        id: provider,
        label: name,
        events: Object.keys(events),
        mode: "stream",
        async read(ctx) {
          if (
            ctx.config.credentialId !== ctx.credentialId ||
            ctx.config.event !== ctx.event
          )
            throw new StreamCheckpointError();
          try {
            return await vault.source(provider, ctx.credentialId, ctx);
          } catch (error) {
            if (error instanceof SourceLost) throw new StreamCheckpointError();
            throw Error("Unavailable event source.");
          }
        },
      }),
    ),
    {
      id: "mongodb",
      label: "MongoDB",
      mode: "stream",
      events: ["insert", "update", "replace", "delete"],
      read: (ctx) =>
        observe("integration.stream", { mode: "mongodb" }, async (span) => {
          span.setAttribute("workflow.trigger.provider", "mongodb");
          const page = await streamMongodb(vault, ctx);
          span.setAttribute("workflow.trigger.events", page.events.length);
          span.setAttribute("workflow.trigger.backlog", !!page.hasMore);
          return page;
        }),
    },
    database("mysql", "MySQL", pollMysql),
    database("postgres", "PostgreSQL", pollPostgres),
    {
      id: "github",
      label: "GitHub issues",
      mode: "poll",
      events: ["issue_updates"],
      intervalMs: 60000,
      async poll({ credentialId, repository, cursor, signal }) {
        if (!repository) throw Error("Missing GitHub repository.");
        return observe("integration.poll", { mode: "github" }, () =>
          vault.withGitHub(credentialId, (token, account) =>
            read(
              {
                token,
                credentialId,
                signal,
                transport: limiter
                  ? quotaTransport(limiter, githubPolicy(account, "issues"))
                  : undefined,
              },
              repository,
              cursor,
            ),
          ),
        );
      },
    },
  ]);
}
