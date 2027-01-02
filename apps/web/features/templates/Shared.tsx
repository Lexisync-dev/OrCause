import { definitions, isConnector } from "@workflow/node-definitions";
import { Button, PageHeader, ResourceState } from "@workflow/ui";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useState } from "react";
import { useContentTransition } from "../../components/shared/useContentTransition";
import { templateSnapshot } from "../../lib/api/actions";
import { useApiQuery } from "../../lib/query/useApi";
import { toDraft } from "../workflow-builder/model/graph";
import { Form } from "../workflows/ImportWorkflow";
import { parseTransfer } from "../workflows/transfer";
import { templates } from "./catalog";

const Graph = dynamic(() => import("./TemplateGraph"), {
  ssr: false,
  loading: () => (
    <div className="h-72 animate-pulse bg-muted motion-reduce:animate-none" />
  ),
});
export function TemplateDetail({
  id,
  installed,
}: {
  id: string;
  installed: () => void;
}) {
  const builtin = templates.find((t) => t.id === id);
  const query = useApiQuery(["template", id], () => templateSnapshot(id), {
    enabled: !builtin,
    gcTime: 0,
    select: (value) => parseTransfer(JSON.stringify(value)),
  });
  const file = builtin
    ? { draft: toDraft(builtin.create()), slots: [] }
    : query.data;
  const [setup, set] = useState(false);
  const scope = useContentTransition<HTMLDivElement>(
    setup ? "setup" : "review",
  );
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <Link
        href="/templates"
        className="text-sm text-muted-foreground hover:underline"
      >
        ← Templates
      </Link>
      {!file ? (
        <ResourceState
          state={query.error ? "error" : "loading"}
          title={
            query.error
              ? "Template unavailable or incompatible"
              : "Loading template…"
          }
        />
      ) : (
        <>
          <PageHeader
            title={file.draft.name}
            description={builtin?.description ?? "Workspace template"}
          />
          <div className="flex gap-3 border-b pb-3 text-xs">
            <span className={setup ? "text-muted-foreground" : "font-semibold"}>
              01 Review
            </span>{" "}
            /{" "}
            <span className={setup ? "font-semibold" : "text-muted-foreground"}>
              02 Configure draft
            </span>
          </div>
          <div ref={scope} className="space-y-4">
            <div hidden={setup}>
              <Graph draft={file.draft} />
            </div>
            {!setup ? (
              <>
                <div className="space-y-2 rounded-lg border p-4 text-sm">
                  <strong>
                    {file.draft.nodes.length} nodes · {file.draft.edges.length}{" "}
                    connections · {file.slots.length} credential bindings
                  </strong>
                  <p className="text-muted-foreground">
                    {[
                      ...new Set(
                        file.draft.nodes.map((n) => definitions[n.kind].name),
                      ),
                    ].join(" · ")}
                  </p>
                  {file.draft.nodes.map((n) =>
                    n.kind === "github" ||
                    n.kind === "githubTrigger" ||
                    isConnector(n.kind) ||
                    n.kind === "redis" ||
                    n.kind === "mongodb" ||
                    n.kind === "mysql" ||
                    n.kind === "postgres" ||
                    n.kind === "redisTrigger" ||
                    n.kind === "rabbitmqTrigger" ||
                    n.kind === "kafkaTrigger" ||
                    n.kind === "telegramTrigger" ||
                    n.kind === "s3Trigger" ||
                    n.kind === "mongodbTrigger" ||
                    n.kind === "mysqlTrigger" ||
                    n.kind === "postgresTrigger" ||
                    n.kind === "driveTrigger" ||
                    n.kind === "gmailTrigger" ||
                    n.kind === "sheetsTrigger" ||
                    n.kind === "googleDrive" ||
                    n.kind === "googleSheets" ||
                    n.kind === "gmailSend" ||
                    n.kind === "slackSend" ||
                    n.kind === "httpRequest" ||
                    n.kind === "webhook" ||
                    n.kind === "waitForWebhook" ||
                    n.kind === "errorTrigger" ? (
                      <p key={n.id} className="wrap-anywhere">
                        {n.label} ·{" "}
                        {n.kind === "errorTrigger"
                          ? "Reconnect source workflow in the builder"
                          : n.kind === "httpRequest"
                            ? `${n.config.method} ${n.config.url}`
                            : definitions[n.kind].name}{" "}
                        {file.slots.includes(n.id)
                          ? "· Credential required"
                          : ""}
                      </p>
                    ) : null,
                  )}
                </div>
                <Button onClick={() => set(true)}>Configure draft</Button>
              </>
            ) : null}
            <div hidden={!setup}>
              <div className="grid gap-3 text-sm border p-4 rounded-lg bg-card">
                <p className="text-muted-foreground">
                  Creates an unpublished copy. Check sample data and connections
                  before running.
                </p>
                <Form initial={file} onCreated={installed} />
                <Button variant="ghost" onClick={() => set(false)}>
                  Back to preview
                </Button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
