"use client";
import { JsonBlock } from "@workflow/data-viewer";
import { Button, PageHeader, ResourceState, SearchField } from "@workflow/ui";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useContentTransition } from "../../components/shared/useContentTransition";
import { WorkspaceDetails } from "../../components/shared/WorkspaceDetails";
import { saveWorkflow, testWorkflow } from "../../lib/api/actions";
import { apiMessage } from "../../lib/query/client";
import { workflowKeys } from "../../lib/query/keys";
import { useApiMutation } from "../../lib/query/useApi";
import {
  type Draft,
  serialize,
  toDraft,
} from "../workflow-builder/model/graph";
import { Glyph } from "../workflow-builder/nodes/NodeGlyph";
import { WorkflowPreview } from "../workflow-builder/toolbar/WorkflowPreview";
import { templates } from "./catalog";
import { Shared } from "./Shared";

export default function Gallery() {
  const [search, set] = useState("");
  const matches = templates.filter((t) => {
    const draft = t.create();
    return [draft.name, t.description, ...draft.nodes.map((n) => n.data.kind)]
      .join(" ")
      .toLowerCase()
      .includes(search.trim().toLowerCase());
  });
  return (
    <>
      <PageHeader title="Templates" actionsClassName="max-sm:w-full">
        <SearchField
          className="sm:w-72 max-sm:max-w-none"
          placeholder="Search by task or node"
          label="Search templates"
          value={search}
          onChange={(e) => set(e.target.value)}
        />
      </PageHeader>
      <Shared search={search} />
      {!matches.length && (
        <ResourceState state="empty" title="No matching built-in templates.">
          <Button variant="ghost" onClick={() => set("")}>
            Clear search
          </Button>
        </ResourceState>
      )}
      {matches.map((t) => (
        <Template
          key={t.create().name}
          draft={t.create()}
          description={t.description}
        />
      ))}
    </>
  );
}
function Template({
  draft,
  description,
}: {
  draft: Draft;
  description: string;
}) {
  const save = useApiMutation(saveWorkflow, [workflowKeys.list]);
  const preview = useApiMutation(testWorkflow);
  const router = useRouter();
  const output = useContentTransition<HTMLDivElement>(
    preview.data ? String(preview.submittedAt) : undefined,
  );
  return (
    <article className="mt-4 space-y-3 rounded-lg border bg-card p-5 text-sm [--line:var(--border)] @container">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex w-full items-center justify-center rounded-md bg-muted p-2 @2xl:w-60 [&>svg]:max-h-24">
          <WorkflowPreview symbolSize={36} {...toDraft(draft)} />
        </div>
        <div className="mr-auto min-w-0 basis-full @2xl:basis-56 grow">
          <h2 className="text-lg font-medium">{draft.name}</h2>
          <p className="text-muted-foreground">{description}</p>
        </div>
        <Button
          variant="outline"
          disabled={preview.isPending}
          onClick={() => preview.mutate([serialize(draft)])}
        >
          {preview.isPending ? "Testing…" : "Test sample"}
        </Button>
        <Button
          disabled={save.isPending}
          onClick={() =>
            save.mutate([toDraft(draft)], {
              onSuccess: (w) => router.push(`/builder?workflow=${w.id}`),
            })
          }
        >
          Use template
        </Button>
      </div>
      <WorkspaceDetails
        label={
          <>
            {draft.nodes.length} nodes · {draft.edges.length} connections
          </>
        }
      >
        <ol className="my-3 grid gap-2 wrap-anywhere @2xl:grid-cols-2">
          {draft.nodes.map((n) => (
            <li key={n.id} className="flex items-center gap-2">
              <Glyph kind={n.data.kind} />
              {n.data.label}
              <small className="text-muted-foreground">
                {draft.edges
                  .filter((e) => e.source === n.id)
                  .map((e) => `${e.sourceHandle} → ${e.target}`)
                  .join(" · ")}
              </small>
            </li>
          ))}
        </ol>
        <JsonBlock
          value={JSON.parse(draft.nodes[0].data.config.json)}
          label="sample input"
        />
      </WorkspaceDetails>
      {(save.error || preview.error) && (
        <p role="alert">
          {apiMessage(
            save.error ?? preview.error,
            "Request failed. Try again.",
          )}
        </p>
      )}
      {preview.data && (
        <div ref={output}>
          <strong>Sample · {preview.data.status}</strong>
          <JsonBlock
            value={preview.data.errorMessage ?? preview.data.output}
            label="sample output"
          />
        </div>
      )}
    </article>
  );
}
