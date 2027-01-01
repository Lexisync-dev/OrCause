import { CredentialVault } from "@workflow/credentials";
import { LOCAL_WORKSPACE_ID } from "@workflow/database";
import { pollGithubIssues } from "@workflow/integrations";
import { observe } from "@workflow/observability";
import {
  githubPolicy,
  type Limiter,
  quotaTransport,
} from "@workflow/rate-limiter";
import { pollPostgres, TriggerRegistry } from "@workflow/triggers";
import type { DataSource } from "typeorm";

// Registered only by the scheduler. Generic webhook activation cannot select
// this adapter or supply a different credential or destination.
export function schedulerTriggers(
  db: DataSource,
  limiter?: Limiter,
  read = pollGithubIssues,
) {
  const vault = new CredentialVault(db, LOCAL_WORKSPACE_ID);
  return new TriggerRegistry([
    {
      id: "postgres",
      label: "PostgreSQL",
      mode: "poll",
      events: ["insert", "change"],
      intervalMs: 60000,
      poll: (ctx) =>
        observe(
          "integration.poll",
          { mode: "postgres" },
          async (span) => {
            span.setAttribute("workflow.trigger.provider", "postgres");
            try {
              const page = await pollPostgres(vault, ctx);
              span.setAttribute("workflow.trigger.events", page.events.length);
              span.setAttribute("workflow.trigger.backlog", !!page.hasMore);
              return page;
            } catch {
              // Errors from the driver may contain hostnames, SQL or data.
              throw Error("PostgreSQL poll failed.");
            }
          },
          { failure: () => "failed" },
        ),
    },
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
