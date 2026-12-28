"use client";
import {
  ActionToolbar,
  Button,
  PageHeader,
  ResourceState,
  SearchField,
} from "@workflow/ui";
import Link from "next/link";
import { useState } from "react";
import { useContentTransition } from "../../components/shared/useContentTransition";
import { useDependencies } from "../../lib/query/resources";
export default function Dependencies() {
  const q = useDependencies({
    refetchOnMount: "always",
  });
  const [search, filter] = useState("");
  const [broken, only] = useState(false);
  const [impact, select] = useState("");
  const results = useContentTransition<HTMLDivElement>(
    JSON.stringify([impact, broken]),
  );
  const rows = q.data ?? [];
  const visible = rows.filter(
    (r) =>
      (!impact ||
        [r.credentialId, r.sourceId, r.workflowId].includes(impact)) &&
      (!broken || r.broken) &&
      [r.workflow, r.node, r.source, r.credential, r.kind]
        .join(" ")
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  function trace(id: string) {
    filter("");
    only(false);
    select(id);
  }
  return (
    <>
      <PageHeader
        title="Dependencies"
        description="Select a workflow or credential to see which latest and active versions a change could affect."
      >
        <Button
          variant="outline"
          disabled={q.isFetching}
          onClick={() => void q.refetch()}
        >
          Refresh
        </Button>
      </PageHeader>
      <ActionToolbar variant="filters" aria-label="Dependency filters">
        <SearchField
          label="Search dependencies"
          placeholder="Workflow, node, credential…"
          value={search}
          onChange={(e) => filter(e.target.value)}
        />
        <label>
          <input
            type="checkbox"
            checked={broken}
            onChange={() => only(!broken)}
          />{" "}
          Broken only ({rows.filter((r) => r.broken).length})
        </label>
        {impact && (
          <Button size="sm" variant="secondary" onClick={() => trace("")}>
            Clear impact filter
          </Button>
        )}
      </ActionToolbar>
      {q.error ? (
        <ResourceState
          state="error"
          title="Could not load dependencies. Refresh to retry."
        />
      ) : q.isPending ? (
        <ResourceState state="loading" title="Loading dependencies…" />
      ) : (
        <>
          <p className="py-3 text-xs text-muted-foreground" role="status">
            {visible.length} references across{" "}
            {new Set(visible.map((r) => r.workflowId)).size} workflows
          </p>
          {!visible.length && (
            <ResourceState state="empty" title="No matching dependencies" />
          )}
          <div
            ref={results}
            className="divide-y overflow-hidden rounded-lg border bg-card empty:hidden"
          >
            {visible.map((r) => (
              <article
                key={JSON.stringify([r.workflowId, r.version, r.node])}
                className="grid items-center gap-3 p-4 text-sm wrap-anywhere hover:bg-muted/50 lg:grid-cols-[1fr_auto_1fr_auto]"
              >
                <div className="min-w-0">
                  <button
                    type="button"
                    className="max-w-full truncate font-medium hover:underline"
                    onClick={() => trace(r.workflowId)}
                  >
                    {r.workflow}
                  </button>
                  <p className="text-xs text-muted-foreground">
                    v{r.version} {r.active ? "· Active" : ""} · {r.node}
                  </p>
                </div>
                <span className="text-xs text-muted-foreground">uses →</span>
                <div>
                  {r.sourceId || r.credentialId ? (
                    <button
                      type="button"
                      className="text-left underline underline-offset-4"
                      onClick={() => trace(r.sourceId ?? r.credentialId ?? "")}
                    >
                      {r.source ?? r.credential}
                    </button>
                  ) : null}
                  <p className="text-xs text-muted-foreground">{r.kind}</p>
                  {r.broken && (
                    <strong className="text-destructive">
                      Missing or unavailable reference
                    </strong>
                  )}
                </div>
                <Link
                  className="underline"
                  href={`/builder?workflow=${r.workflowId}`}
                >
                  Open workflow
                </Link>
              </article>
            ))}
          </div>
        </>
      )}
    </>
  );
}
