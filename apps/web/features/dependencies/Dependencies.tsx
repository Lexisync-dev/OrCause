"use client";
import {
  ActionToolbar,
  Button,
  PageHeader,
  ResourceState,
  SearchField,
} from "@workflow/ui";
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  List,
  Network,
  RefreshCw,
  X,
} from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import { useContentTransition } from "../../components/shared/useContentTransition";
import { useDependencies } from "../../lib/query/resources";
import s from "./explorer.module.css";
import { nodeLink, reference, traceImpact } from "./impact";

const DependencyGraph = dynamic(() => import("./DependencyGraph"), {
  ssr: false,
  loading: () => (
    <ResourceState state="loading" title="Drawing dependencies…" />
  ),
});
const pageSize = 6;

export default function Dependencies({ initial = "" }: { initial?: string }) {
  const q = useDependencies({ refetchOnMount: "always" });
  const [search, filter] = useState("");
  const [broken, only] = useState(false);
  const [impact, select] = useState(initial);
  const [graph, setGraph] = useState(true);
  const [page, jump] = useState(0);
  const trace = useCallback((id: string) => {
    select(id);
    filter("");
    only(false);
    jump(0);
    window.history.replaceState(
      null,
      "",
      id
        ? `/dependencies?${new URLSearchParams({ impact: id })}`
        : "/dependencies",
    );
  }, []);
  const results = useContentTransition<HTMLDivElement>(
    JSON.stringify([graph, impact, broken, page]),
  );
  const rows = q.data ?? [];
  const affected = useMemo(() => traceImpact(rows, impact), [rows, impact]);
  const focus =
    rows.find((r) => r.workflowId === impact)?.workflow ??
    rows.find((r) => r.credentialId === impact)?.credential ??
    rows.find((r) => r.sourceId === impact)?.source;
  const visible = useMemo(
    () =>
      rows.filter(
        (r) =>
          (!impact || r.workflowId === impact || affected.has(r)) &&
          (!broken || r.broken) &&
          [r.workflow, r.node, r.label, r.source, r.credential, r.kind]
            .join(" ")
            .toLowerCase()
            .includes(search.trim().toLowerCase()),
      ),
    [impact, rows, search, affected, broken],
  );
  const pages = Math.ceil(visible.length / pageSize);
  const current = Math.max(0, Math.min(page, pages - 1));
  const slice = useMemo(
    () => visible.slice(current * pageSize, (current + 1) * pageSize),
    [current, visible],
  );
  const consumers = new Set([...affected].map((r) => r.workflowId));
  const active = new Set(
    [...affected].filter((r) => r.active).map((r) => r.workflowId),
  );
  return (
    <>
      <PageHeader
        title="Dependencies"
        description="Trace a workflow or credential to find affected nodes in the latest and active versions."
      >
        <Button
          variant="outline"
          size="icon"
          aria-label="Refresh dependencies"
          title="Refresh dependencies"
          disabled={q.isFetching}
          onClick={() => void q.refetch()}
        >
          <RefreshCw />
        </Button>
      </PageHeader>
      <ActionToolbar variant="filters" aria-label="Dependency filters">
        <SearchField
          label="Search dependencies"
          placeholder="Workflow, node, credential…"
          value={search}
          onChange={(e) => {
            filter(e.target.value);
            jump(0);
          }}
        />
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={broken}
            onChange={() => {
              only(!broken);
              jump(0);
            }}
          />
          Broken only ({rows.filter((r) => r.broken).length})
        </label>
        <div className="ml-auto flex gap-1">
          <Button
            variant={graph ? "secondary" : "ghost"}
            size="sm"
            aria-pressed={graph}
            onClick={() => setGraph(true)}
          >
            <Network />
            Graph
          </Button>
          <Button
            variant={!graph ? "secondary" : "ghost"}
            size="sm"
            aria-pressed={!graph}
            onClick={() => setGraph(false)}
          >
            <List />
            List
          </Button>
        </div>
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
          {impact && (
            <div className={s.focus}>
              <strong>{focus ?? "Unavailable reference"}</strong>
              <span>
                {consumers.size} dependent workflows · {active.size} with active
                triggers
              </span>
              <Button
                className="ml-auto"
                size="sm"
                variant="ghost"
                onClick={() => trace("")}
              >
                <X />
                Clear impact filter
              </Button>
            </div>
          )}
          <div className="my-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <p role="status">
              {visible.length} bindings across{" "}
              {new Set(visible.map((r) => r.workflowId)).size} workflows
            </p>
            {graph && pages > 1 && (
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="icon-sm"
                  aria-label="Previous bindings"
                  disabled={!current}
                  onClick={() => jump(current - 1)}
                >
                  <ChevronLeft />
                </Button>
                {current + 1} / {pages}
                <Button
                  variant="outline"
                  size="icon-sm"
                  aria-label="Next bindings"
                  disabled={current + 1 >= pages}
                  onClick={() => jump(current + 1)}
                >
                  <ChevronRight />
                </Button>
              </div>
            )}
          </div>
          <div ref={results}>
            {!visible.length ? (
              <ResourceState state="empty" title="No matching dependencies" />
            ) : graph ? (
              <>
                <DependencyGraph rows={slice} trace={trace} impact={impact} />
                <p className="mt-3 text-xs text-muted-foreground">
                  Select a workflow or credential to trace its impact. Open a
                  node to inspect its version. Dashed lines mark unavailable
                  references.
                </p>
              </>
            ) : (
              <div className="divide-y rounded-lg border bg-card">
                {visible.map((r) => {
                  const target = reference(r);
                  return (
                    <article
                      key={JSON.stringify([r.workflowId, r.version, r.node])}
                      className={s.row}
                    >
                      <div>
                        <button
                          type="button"
                          className="font-medium"
                          onClick={() => trace(r.workflowId)}
                        >
                          {r.workflow}
                        </button>
                        <small>
                          v{r.version} · {r.active ? "Active" : "Latest"}
                        </small>
                      </div>
                      <div>
                        {r.label || r.node}
                        <small>{r.kind}</small>
                      </div>
                      <div>
                        {target?.id ? (
                          <button
                            type="button"
                            onClick={() => trace(target.id)}
                          >
                            {target.name}
                          </button>
                        ) : (
                          (target?.name ?? "No binding")
                        )}
                        {r.broken && (
                          <strong className="block text-xs text-destructive">
                            Unavailable
                          </strong>
                        )}
                      </div>
                      <Link
                        className="inline-flex items-center gap-1"
                        href={nodeLink(r)}
                      >
                        Open node
                        <ArrowUpRight size={14} />
                      </Link>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </>
  );
}
