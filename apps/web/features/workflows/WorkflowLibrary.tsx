"use client";

import { definitions } from "@workflow/node-definitions";
import {
  ActionToolbar,
  Button,
  Choice,
  ChoiceOption,
  PageControls,
  PageHeader,
  ResourceState,
  SearchField,
  toast,
} from "@workflow/ui";
import {
  ArrowUpRight,
  LayoutGrid,
  Link2,
  List,
  Plus,
  RefreshCw,
  Workflow,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { WorkspaceShell } from "../../components/layout/WorkspaceShell";
import { workflowThumbnails } from "../../lib/api/actions";
import { apiMessage } from "../../lib/query/client";
import { useWorkflowList } from "../../lib/query/resources";
import { useApiQuery } from "../../lib/query/useApi";
import { Glyph } from "../workflow-builder/nodes/NodeGlyph";
import { WorkflowPreview } from "../workflow-builder/toolbar/WorkflowPreview";
import { Activation } from "./Activation";
import { ImportWorkflow } from "./ImportWorkflow";
import { libraryRows, personalRows } from "./library";
import styles from "./library.module.css";
import { Organize, useOrganization } from "./Organization";
import { WorkflowActions } from "./WorkflowActions";

export default function Home() {
  const [search, setSearch] = useState("");
  const library = useWorkflowList();
  const [grid, setGrid] = useState(false);
  const [status, setStatus] = useState("all");
  const [trigger, setTrigger] = useState("all");
  const [sort, setSort] = useState("recent");
  const [group, setGroup] = useState("all");
  const { items: local, patch, load } = useOrganization();
  useEffect(load, [load]);
  const items = Object.fromEntries(
    (library.data ?? []).map((w) => [
      w.id,
      { ...local[w.id], ...w.organization },
    ]),
  );
  const prefs = (library.data ?? []).map((w) => items[w.id]);
  const folders = new Set(prefs.flatMap((p) => (p?.folder ? [p.folder] : [])));
  const labels = new Set(prefs.flatMap((p) => p?.tags ?? []));
  const rows =
    library.data &&
    personalRows(
      libraryRows(library.data, search, status, sort, trigger, items),
      items,
      group,
    );
  const [requested, setPage] = useState(1);
  const pageSize = 12;
  const page = Math.min(
    requested,
    Math.max(1, Math.ceil((rows?.length ?? 0) / pageSize)),
  );
  const shown = rows?.slice((page - 1) * pageSize, page * pageSize);
  const ids = shown?.map((w) => w.id) ?? [];
  const thumbnails = useApiQuery(
    ["thumbnails", shown?.map((w) => [w.id, w.revision])],
    () => workflowThumbnails(ids),
    { enabled: grid && !!ids.length, staleTime: 60_000 },
  );
  useEffect(() => {
    try {
      setGrid(localStorage.getItem("workflow:library:view") === "grid");
    } catch {}
  }, []);
  return (
    <WorkspaceShell page="Workflows">
      <PageHeader
        title="Workflows"
        actionsClassName="max-sm:w-full max-sm:*:grow max-sm:[&_[data-variant=default]]:w-full"
      >
        <ImportWorkflow />
        <Button asChild variant="outline">
          <Link href="/builder">Resume local draft</Link>
        </Button>
        <Button asChild>
          <Link href="/builder?workflow=new">
            <Plus />
            New workflow
          </Link>
        </Button>
      </PageHeader>
      <ActionToolbar
        aria-label="Workflow filters"
        className="mb-4 max-sm:[&_[data-slot=select-trigger]]:grow"
      >
        <SearchField
          label="Search workflows"
          placeholder="Search names, tags or folders"
          value={search}
          className="mr-auto min-w-44 sm:flex-1 max-sm:max-w-none"
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
        <Choice
          aria-label="Collection"
          value={group}
          onValueChange={(chosenValue) => {
            setGroup(chosenValue);
            setPage(1);
          }}
        >
          <ChoiceOption value="all">All workflows</ChoiceOption>
          <ChoiceOption value="favorites">Favorites</ChoiceOption>
          <ChoiceOption value="recent">Recently opened</ChoiceOption>
          {[...folders].sort().map((f) => (
            <ChoiceOption key={f} value={`folder:${f}`}>
              Folder / {f}
            </ChoiceOption>
          ))}
          {[...labels].sort().map((t) => (
            <ChoiceOption key={t} value={`tag:${t}`}>
              Tag / {t}
            </ChoiceOption>
          ))}
        </Choice>
        <Choice
          aria-label="Workflow status"
          value={status}
          onValueChange={(chosenValue) => {
            setStatus(chosenValue);
            setPage(1);
          }}
        >
          {["all", "draft", "published", "active"].map((k) => (
            <ChoiceOption key={k} value={k}>
              {k === "all" ? "All states" : k[0].toUpperCase() + k.slice(1)}
            </ChoiceOption>
          ))}
        </Choice>
        <Choice
          aria-label="Trigger type"
          value={trigger}
          onValueChange={(v) => {
            setTrigger(v);
            setPage(1);
          }}
        >
          <ChoiceOption value="all">All triggers</ChoiceOption>
          {(["manual", "schedule", "webhook", "errorTrigger"] as const).map(
            (kind) => (
              <ChoiceOption key={kind} value={kind}>
                {definitions[kind].name}
              </ChoiceOption>
            ),
          )}
        </Choice>
        <Choice
          disabled={group === "recent"}
          aria-label="Sort workflows"
          value={sort}
          onValueChange={(chosenValue) => {
            setSort(chosenValue);
            setPage(1);
          }}
        >
          <ChoiceOption value="recent">Last updated</ChoiceOption>
          <ChoiceOption value="oldest">Oldest first</ChoiceOption>
          <ChoiceOption value="name">Name A–Z</ChoiceOption>
        </Choice>
        <Button
          variant="ghost"
          size="icon"
          aria-label={grid ? "List view" : "Grid view"}
          title={grid ? "List view" : "Grid view"}
          onClick={() => {
            setGrid(!grid);
            try {
              localStorage.setItem(
                "workflow:library:view",
                grid ? "list" : "grid",
              );
            } catch {}
          }}
        >
          {grid ? <List /> : <LayoutGrid />}
        </Button>
        <Button
          size="icon"
          variant="ghost"
          aria-label="Refresh workflows"
          disabled={library.isFetching}
          onClick={() => void library.refetch()}
        >
          <RefreshCw className={library.isFetching ? "animate-spin" : ""} />
        </Button>
      </ActionToolbar>
      {grid && thumbnails.isError && (
        <div role="status" className="mb-3 text-sm">
          Previews unavailable.{" "}
          <Button
            size="sm"
            variant="outline"
            onClick={() => void thumbnails.refetch()}
          >
            Retry previews
          </Button>
        </div>
      )}
      {library.isError && (
        <ResourceState
          state="error"
          title={apiMessage(library.error, "Could not load workflows.")}
        >
          <Button variant="outline" onClick={() => void library.refetch()}>
            Try again
          </Button>
        </ResourceState>
      )}
      {library.isPending && (
        <ResourceState state="loading" title="Loading workflows…" />
      )}
      {shown && shown.length > 0 && (
        <ul
          className={
            grid
              ? "grid gap-3 sm:grid-cols-2 xl:grid-cols-3"
              : "divide-y divide-border-subtle rounded-lg border bg-card"
          }
        >
          {shown.map((entry) => {
            const thumbnail = thumbnails.data?.find(
              (t) => t.id === entry.id && t.revision === entry.revision,
            );
            return (
              <li
                key={entry.id}
                className={
                  grid
                    ? styles.card
                    : "flex flex-wrap items-center px-3 py-1 transition-colors hover:bg-muted max-sm:pb-2"
                }
              >
                {grid && (
                  <Link
                    tabIndex={-1}
                    aria-hidden="true"
                    className={styles.diagram}
                    href={`/builder?workflow=${entry.id}`}
                    onClick={() => patch(entry.id, { opened: Date.now() })}
                  >
                    {thumbnail?.nodes.length ? (
                      <>
                        <WorkflowPreview {...thumbnail} />
                        <small>
                          {thumbnail.nodes.length} nodes ·{" "}
                          {thumbnail.edges.length} connections
                        </small>
                      </>
                    ) : (
                      <span>
                        {thumbnails.isPending
                          ? "Loading preview…"
                          : "No preview"}
                      </span>
                    )}
                  </Link>
                )}
                <Link
                  onClick={() => patch(entry.id, { opened: Date.now() })}
                  href={`/builder?workflow=${entry.id}`}
                  className={`flex min-w-0 items-center gap-3 px-1 py-3 font-medium ${grid ? "" : "basis-44 grow max-sm:basis-full max-sm:py-2"}`}
                >
                  <span className="w-8 shrink-0">
                    {entry.trigger ? (
                      <Glyph kind={entry.trigger} />
                    ) : (
                      <Workflow size={20} />
                    )}
                  </span>
                  <span
                    className={
                      grid
                        ? "min-w-0"
                        : "grid min-w-0 flex-1 items-center gap-1 grid-cols-[minmax(0,1fr)_auto] lg:grid-cols-[minmax(0,1fr)_120px_114px] lg:gap-4"
                    }
                  >
                    <span className="block min-w-0 row-span-2 lg:row-span-1">
                      <span className="block truncate text-sm">
                        {entry.name}
                      </span>
                      <span className="block truncate text-xs font-normal text-muted-foreground">
                        {[
                          items[entry.id]?.folder,
                          ...(items[entry.id]?.tags ?? []),
                        ]
                          .filter(Boolean)
                          .join(" / ")}
                      </span>
                      <span className="block text-xs font-normal text-muted-foreground">
                        {entry.trigger
                          ? definitions[entry.trigger].name
                          : "No trigger"}
                      </span>
                    </span>
                    <span className="flex flex-wrap gap-x-2 text-xs font-normal max-lg:justify-end lg:flex-col">
                      <span>
                        {entry.published ? "Published" : "Draft"} v
                        {entry.versionNo}
                      </span>
                      {entry.activeVersionNo != null && (
                        <span className="font-medium text-success">
                          Active v{entry.activeVersionNo}
                        </span>
                      )}
                    </span>
                    <time
                      className="text-xs font-normal text-muted-foreground max-lg:text-right"
                      dateTime={entry.updatedAt}
                      title={new Date(entry.updatedAt).toLocaleString()}
                    >
                      {new Date(entry.updatedAt).toLocaleDateString(undefined, {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </time>
                  </span>
                </Link>
                <ActionToolbar
                  aria-label={`Actions for ${entry.name}`}
                  className={`ml-auto justify-end gap-0.5 max-sm:w-full ${grid ? "w-full border-t pt-2" : ""}`}
                >
                  <Button variant="ghost" size="sm" asChild>
                    <Link
                      href={`/versions?workflow=${entry.id}`}
                      aria-label={`Versions of ${entry.name}`}
                    >
                      Versions
                    </Link>
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    title="Copy workflow link"
                    aria-label={`Copy link to ${entry.name}`}
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(
                          new URL(
                            `/builder?workflow=${entry.id}`,
                            location.origin,
                          ).href,
                        );
                        toast.success("Workflow link copied");
                      } catch {
                        toast.error("Clipboard access unavailable");
                      }
                    }}
                  >
                    <Link2 />
                  </Button>
                  <Activation entry={entry} />
                  <Organize entry={entry} />
                  <WorkflowActions entry={entry} />
                </ActionToolbar>
              </li>
            );
          })}
        </ul>
      )}
      {rows && (
        <PageControls
          label="Workflow pages"
          page={page}
          pageSize={pageSize}
          total={rows.length}
          onPageChange={setPage}
        />
      )}
      {rows && !rows.length && !library.isError && (
        <ResourceState
          state="empty"
          title={
            library.data?.length ? "No matching workflows" : "No workflows yet"
          }
          description={
            library.data?.length
              ? "Try a different search or collection."
              : "Start with a blank workflow or try the order fulfillment template."
          }
        >
          {!!library.data?.length && (
            <Button
              variant="outline"
              onClick={() => {
                setSearch("");
                setGroup("all");
                setStatus("all");
                setTrigger("all");
                setPage(1);
              }}
            >
              Clear filters
            </Button>
          )}
        </ResourceState>
      )}
      <footer className="mt-5 flex flex-wrap justify-between gap-3 text-sm text-muted-foreground">
        <Link
          className="flex items-center gap-1 hover:underline"
          href="/builder?workflow=order-starter"
        >
          Try the order fulfillment template <ArrowUpRight size={15} />
        </Link>
      </footer>
    </WorkspaceShell>
  );
}
