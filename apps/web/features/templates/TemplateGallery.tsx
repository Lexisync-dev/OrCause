"use client";
import { JsonBlock } from "@workflow/data-viewer";
import { isConnector } from "@workflow/node-definitions";
import {
  Button,
  Choice,
  ChoiceOption,
  CollectionButton,
  PageHeader,
  ResourceState,
  SearchField,
  toast,
} from "@workflow/ui";
import {
  Boxes,
  Clock3,
  LayoutGrid,
  PanelsTopLeft,
  Star,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { useContentTransition } from "../../components/shared/useContentTransition";
import { WorkspaceDetails } from "../../components/shared/WorkspaceDetails";
import {
  listTemplates,
  removeTemplate,
  saveWorkflow,
  testWorkflow,
} from "../../lib/api/actions";
import { apiMessage } from "../../lib/query/client";
import { workflowKeys } from "../../lib/query/keys";
import { useApiMutation, useApiQuery } from "../../lib/query/useApi";
import { useSavedIds } from "../../lib/stores/useSavedIds";
import {
  type Draft,
  serialize,
  toDraft,
} from "../workflow-builder/model/graph";
import { Glyph } from "../workflow-builder/nodes/NodeGlyph";
import { WorkflowPreview } from "../workflow-builder/toolbar/WorkflowPreview";
import { builtIns, findTemplates } from "./market";
import { TemplateDetail } from "./Shared";
export default function Gallery({ selected }: { selected?: string }) {
  const [search, set] = useState("");
  const [scope, choose] = useState("All");
  const [category, pick] = useState("");
  const indicator = useId();
  const list = useContentTransition<HTMLDivElement>(`${scope}:${category}`);
  const favorites = useSavedIds("workflow:templates:favorites");
  const recent = useSavedIds("workflow:templates:recent", 12);
  const shared = useApiQuery(["templates"], listTemplates, {
    enabled: !selected,
  });
  const remove = useApiMutation(removeTemplate, [["templates"]]);
  const matches = findTemplates(
    shared.data ?? [],
    search,
    scope,
    category,
    favorites.ids,
    recent.ids,
  );
  const categories = [
    ...new Set([...builtIns, ...(shared.data ?? [])].map((t) => t.category)),
  ].sort();
  if (selected)
    return (
      <TemplateDetail
        key={selected}
        id={selected}
        installed={() => recent.remember(selected)}
      />
    );
  return (
    <>
      <PageHeader
        title="Templates"
        description="Explore a workflow, try a sample or configure your own draft."
        actionsClassName="max-sm:w-full"
      >
        <SearchField
          className="sm:w-72 max-sm:max-w-none"
          placeholder="Task, node or category"
          label="Search templates"
          value={search}
          onChange={(e) => set(e.target.value)}
        />
      </PageHeader>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b max-sm:pb-2">
        <div className="flex min-w-0 gap-5 overflow-x-auto [scrollbar-width:none]">
          {(
            [
              ["All", LayoutGrid],
              ["Built-in", Boxes],
              ["Workspace", PanelsTopLeft],
              ["Favorites", Star],
              ["Recently used", Clock3],
            ] as const
          ).map(([label, Icon]) => (
            <CollectionButton
              key={label}
              active={scope === label}
              indicator={indicator}
              onClick={() => choose(label)}
            >
              <Icon size={15} />
              {label}
            </CollectionButton>
          ))}
        </div>
        <Choice
          className="sm:ml-auto sm:w-52"
          aria-label="Template category"
          value={category}
          onValueChange={pick}
        >
          <ChoiceOption value="">All categories</ChoiceOption>
          {categories.map((c) => (
            <ChoiceOption key={c} value={c}>
              {c}
            </ChoiceOption>
          ))}
        </Choice>
      </div>
      <div ref={list}>
        {shared.error && (
          <Button variant="outline" onClick={() => void shared.refetch()}>
            Retry workspace templates
          </Button>
        )}
        {!matches.length && (
          <ResourceState
            state={shared.isPending ? "loading" : "empty"}
            title={
              shared.isPending ? "Loading templates…" : "No matching templates"
            }
          >
            <Button
              variant="ghost"
              onClick={() => {
                set("");
                pick("");
                choose("All");
              }}
            >
              Clear filters
            </Button>
          </ResourceState>
        )}
        {matches.map((t) => {
          const favorite = favorites.ids.includes(t.id);
          const actions = (
            <div
              key={t.id}
              className="flex items-center gap-2 text-xs text-muted-foreground"
            >
              <span className="mr-auto truncate">
                {t.category} · {"create" in t ? "Built-in" : "Workspace"}
              </span>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Favorite ${t.name}`}
                aria-pressed={favorite}
                onClick={() => favorites.remember(t.id, true)}
              >
                <Star fill={favorite ? "currentColor" : "none"} />
              </Button>
              {!("create" in t) && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Remove ${t.name}`}
                  disabled={remove.isPending}
                  onClick={() => {
                    if (
                      window.confirm(
                        `Remove “${t.name}” from workspace templates? Existing copies stay intact.`,
                      )
                    )
                      remove.mutate([t.id], {
                        onError: () =>
                          toast.error("Could not remove template."),
                      });
                  }}
                >
                  <Trash2 />
                </Button>
              )}
              <Button variant="outline" size="sm" asChild>
                <Link href={`/templates?id=${t.id}`}>Preview and use</Link>
              </Button>
            </div>
          );
          return "create" in t ? (
            <Template
              key={t.id}
              draft={t.create()}
              description={t.description}
              actions={actions}
              installed={() => recent.remember(t.id)}
            />
          ) : (
            <article
              className="mt-4 space-y-3 rounded-lg border bg-card p-5 text-sm"
              key={t.id}
            >
              {actions}
              <h2 className="text-lg font-medium wrap-anywhere">{t.name}</h2>
              <p className="text-muted-foreground">
                {t.nodes} nodes · {t.credentials} credential bindings ·{" "}
                {t.kinds.join(" · ")}
              </p>
            </article>
          );
        })}
      </div>
    </>
  );
}
function Template({
  draft,
  description,
  actions,
  installed,
}: {
  draft: Draft;
  description: string;
  actions: React.ReactNode;
  installed: () => void;
}) {
  const save = useApiMutation(saveWorkflow, [workflowKeys.list]);
  const preview = useApiMutation(testWorkflow);
  const router = useRouter();
  const output = useContentTransition<HTMLDivElement>(
    preview.data ? String(preview.submittedAt) : undefined,
  );
  return (
    <article className="mt-4 space-y-3 rounded-lg border bg-card p-5 text-sm [--line:var(--border)] @container">
      {actions}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex w-full items-center justify-center rounded-md bg-muted p-2 @2xl:w-60 [&>svg]:max-h-24">
          <WorkflowPreview symbolSize={36} {...toDraft(draft)} />
        </div>
        <div className="mr-auto min-w-0 basis-full @2xl:basis-56 grow">
          <h2 className="text-lg font-medium">{draft.name}</h2>
          <p className="text-muted-foreground">{description}</p>
        </div>
        {draft.nodes[0].data.kind === "manual" &&
          !draft.nodes.some(
            (n) =>
              n.data.kind === "github" ||
              isConnector(n.data.kind) ||
              n.data.kind === "redis" ||
              n.data.kind === "mongodb" ||
              n.data.kind === "mysql" ||
              n.data.kind === "postgres" ||
              n.data.kind === "driveTrigger" ||
              n.data.kind === "gmailTrigger" ||
              n.data.kind === "sheetsTrigger" ||
              n.data.kind === "googleDrive" ||
              n.data.kind === "googleSheets" ||
              n.data.kind === "gmailSend" ||
              n.data.kind === "slackSend",
          ) && (
            <Button
              variant="outline"
              disabled={preview.isPending}
              onClick={() => preview.mutate([serialize(draft)])}
            >
              {preview.isPending ? "Testing…" : "Test sample"}
            </Button>
          )}
        <Button
          disabled={save.isPending}
          onClick={() =>
            save.mutate([toDraft(draft)], {
              onSuccess: (w) => {
                installed();
                router.push(`/builder?workflow=${w.id}`);
              },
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
        {draft.nodes[0].data.kind === "manual" && (
          <JsonBlock
            value={JSON.parse(draft.nodes[0].data.config.json)}
            label="sample input"
          />
        )}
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
