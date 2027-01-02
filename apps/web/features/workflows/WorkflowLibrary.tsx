"use client";

import { definitions } from "@workflow/node-definitions";
import {
  ActionToolbar,
  Button,
  Choice,
  ChoiceOption,
  CollectionButton,
  motionPresets,
  PageControls,
  PageHeader,
  ResourceState,
  SearchField,
} from "@workflow/ui";
import {
  ArrowUpRight,
  Clock3,
  FolderTree,
  LayoutGrid,
  List,
  PenLine,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Star,
  Workflow,
} from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { useContentTransition } from "../../components/shared/useContentTransition";
import { workflowThumbnails } from "../../lib/api/actions";
import { apiMessage } from "../../lib/query/client";
import { useWorkflowList } from "../../lib/query/resources";
import { useApiQuery } from "../../lib/query/useApi";
import { toDraft } from "../workflow-builder/model/graph";
import { orderStarter } from "../workflow-builder/model/order-starter";
import { WorkflowPreview } from "../workflow-builder/toolbar/WorkflowPreview";
import { ImportWorkflow } from "./ImportWorkflow";
import { LibraryTools } from "./LibraryTools";
import { libraryRows, personalRows } from "./library";
import styles from "./library.module.css";
import { useOrganization } from "./Organization";
import { folderPaths, useLibraryViews } from "./views";
import { WorkflowEntry } from "./WorkflowEntry";

const collections = [
  ["all", "All", Workflow],
  ["favorites", "Favorites", Star],
  ["recent", "Recent", Clock3],
] as const;
const views = [
  ["grid", LayoutGrid],
  ["list", List],
] as const;

export default function Home() {
  const viewState = useLibraryViews();
  const { search, collection, status, trigger, sort, group } = viewState.view;
  const [tools, openTools] = useState(false);
  const [selection, select] = useState<string[]>([]);

  function setSearch(search: string) {
    viewState.update({ search });
  }
  function setCollection(collection: string) {
    viewState.update({ collection });
  }
  function setStatus(status: string) {
    viewState.update({ status });
  }
  function setTrigger(trigger: string) {
    viewState.update({ trigger });
  }
  function setSort(sort: string) {
    viewState.update({ sort });
  }
  function setGroup(group: string) {
    viewState.update({ group });
  }
  const library = useWorkflowList();
  const [grid, setGrid] = useState(true);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const { items: local, patch, load } = useOrganization();
  useEffect(load, [load]);
  const items = Object.fromEntries(
    (library.data ?? []).map((w) => [
      w.id,
      { ...local[w.id], ...w.organization },
    ]),
  );
  const prefs = (library.data ?? []).map((w) => items[w.id]);
  const folders = new Set(folderPaths(prefs.map((p) => p?.folder ?? "")));
  const labels = new Set(prefs.flatMap((p) => p?.tags ?? []));
  const filterCount = [status, trigger, collection].filter(
    (v) => v !== "all",
  ).length;
  const filtered =
    library.data &&
    libraryRows(library.data, search, status, sort, trigger, items);
  const scoped =
    filtered && collection !== "all"
      ? personalRows(filtered, items, collection)
      : filtered;
  const rows =
    scoped && group !== "all" ? personalRows(scoped, items, group) : scoped;
  const isFiltered = !!search.trim() || filterCount > 0;
  const [requested, setPage] = useState(1);
  const pageSize = 12;
  const page = Math.min(
    requested,
    Math.max(1, Math.ceil((rows?.length ?? 0) / pageSize)),
  );
  const shown = rows?.slice((page - 1) * pageSize, page * pageSize);
  const activeCollection = useId();
  const reduced = useReducedMotion();
  const results = useContentTransition<HTMLUListElement>(
    `${group}-${page}-${grid}`,
  );
  const ids = shown?.map((w) => w.id) ?? [];
  const thumbnails = useApiQuery(
    ["thumbnails", shown?.map((w) => [w.id, w.revision])],
    () => workflowThumbnails(ids),
    { enabled: grid && !!ids.length, staleTime: 60_000 },
  );
  useEffect(() => {
    try {
      setGrid(localStorage.getItem("workflow:library:view") !== "list");
    } catch {}
  }, []);
  return (
    <>
      <PageHeader
        title="Workflows"
        actionsClassName="gap-2 max-sm:w-full max-sm:[&>a:last-child]:ml-auto"
      >
        <Button asChild variant="ghost" size="icon" title="Resume local draft">
          <Link href="/builder" aria-label="Resume local draft">
            <PenLine />
          </Link>
        </Button>
        <ImportWorkflow />
        <Button asChild>
          <Link href="/builder?workflow=new">
            <Plus />
            New workflow
          </Link>
        </Button>
      </PageHeader>
      <div className={styles.library}>
        <ActionToolbar
          aria-label="Workflow collections"
          className={styles.collections}
        >
          {collections.map(([key, label, Icon]) => (
            <CollectionButton
              key={key}
              indicator={activeCollection}
              active={group === key}
              onClick={() => {
                setGroup(key);
                setPage(1);
              }}
            >
              <Icon size={15} />
              {label}
              {key === "all" && library.data && (
                <span>{library.data.length}</span>
              )}
            </CollectionButton>
          ))}
          <Button
            size="icon-sm"
            variant="ghost"
            title="Organize library"
            aria-label="Organize library"
            aria-expanded={tools}
            className="ml-auto"
            onClick={() => {
              openTools(!tools);
              select([]);
            }}
          >
            <FolderTree />
          </Button>
          <Button
            size="icon-sm"
            variant="ghost"
            title="Refresh workflows"
            aria-label="Refresh workflows"
            disabled={library.isFetching}
            onClick={() => void library.refetch()}
          >
            <RefreshCw className={library.isFetching ? "animate-spin" : ""} />
          </Button>
        </ActionToolbar>
        <ActionToolbar
          aria-label="Workflow filters"
          variant="filters"
          className={styles.filters}
        >
          <SearchField
            label="Search workflows"
            placeholder="Search…"
            value={search}
            className="mr-auto flex-1"
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
          <Button
            variant="outline"
            className={styles.toggle}
            aria-label="Toggle filters"
            aria-expanded={filtersOpen}
            aria-controls="workflow-options"
            title="Filter and sort"
            onClick={() => setFiltersOpen(!filtersOpen)}
          >
            <SlidersHorizontal />
            {filterCount || null}
          </Button>
          <div
            className={styles.options}
            id="workflow-options"
            data-open={filtersOpen}
          >
            {(folders.size > 0 || labels.size > 0 || collection !== "all") && (
              <Choice
                aria-label="Collection"
                value={collection}
                onValueChange={(v) => {
                  setCollection(v);
                  setPage(1);
                }}
              >
                <ChoiceOption value="all">Folders &amp; tags</ChoiceOption>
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
            )}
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
              {(
                [
                  "manual",
                  "schedule",
                  "webhook",
                  "driveTrigger",
                  "gmailTrigger",
                  "sheetsTrigger",
                  "notionTrigger",
                  "slackTrigger",
                  "githubTrigger",
                  "redisTrigger",
                  "rabbitmqTrigger",
                  "kafkaTrigger",
                  "telegramTrigger",
                  "s3Trigger",
                  "mongodbTrigger",
                  "mysqlTrigger",
                  "postgresTrigger",
                  "errorTrigger",
                ] as const
              ).map((kind) => (
                <ChoiceOption key={kind} value={kind}>
                  {definitions[kind].name}
                </ChoiceOption>
              ))}
            </Choice>
            <Choice
              disabled={group === "recent"}
              aria-label="Sort workflows"
              value={group === "recent" ? "opened" : sort}
              onValueChange={(chosenValue) => {
                setSort(chosenValue);
                setPage(1);
              }}
            >
              {group === "recent" && (
                <ChoiceOption value="opened">Last opened</ChoiceOption>
              )}
              <ChoiceOption value="recent">Last updated</ChoiceOption>
              <ChoiceOption value="oldest">Oldest first</ChoiceOption>
              <ChoiceOption value="name">Name A–Z</ChoiceOption>
            </Choice>
          </div>
          <div className={styles.views}>
            {views.map(([mode, Icon]) => {
              const label = mode === "grid" ? "Grid view" : "List view";
              return (
                <Button
                  key={mode}
                  variant="ghost"
                  size="icon-sm"
                  aria-label={label}
                  title={label}
                  aria-pressed={grid === (mode === "grid")}
                  onClick={() => {
                    setGrid(mode === "grid");
                    try {
                      localStorage.setItem("workflow:library:view", mode);
                    } catch {}
                  }}
                >
                  <Icon />
                </Button>
              );
            })}
          </div>
        </ActionToolbar>
        {collection.startsWith("folder:") && (
          <nav
            aria-label="Folder breadcrumb"
            className="flex gap-2 flex-wrap text-xs mb-3"
          >
            <button
              type="button"
              onClick={() => {
                setCollection("all");
                setPage(1);
              }}
            >
              All folders
            </button>
            {collection
              .slice(7)
              .split("/")
              .map((part, i, parts) => {
                const path = parts.slice(0, i + 1).join("/");
                return (
                  <span key={path}>
                    {" "}
                    /{" "}
                    <button
                      type="button"
                      className="hover:underline wrap-anywhere"
                      onClick={() => {
                        setCollection(`folder:${path}`);
                        setPage(1);
                      }}
                    >
                      {part}
                    </button>
                  </span>
                );
              })}
          </nav>
        )}
        <AnimatePresence initial={false}>
          {tools && (
            <motion.div
              key="organizer"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={reduced ? motionPresets.instant : motionPresets.enter}
              className="overflow-hidden"
            >
              <LibraryTools
                entries={library.data ?? []}
                items={items}
                selection={selection}
                select={select}
                viewState={viewState}
                resetPage={() => setPage(1)}
                visible={ids}
              />
            </motion.div>
          )}
        </AnimatePresence>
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
          <ul ref={results} className={grid ? styles.grid : styles.list}>
            {shown.map((entry) => (
              <WorkflowEntry
                key={entry.id}
                entry={entry}
                selecting={tools}
                checked={selection.includes(entry.id)}
                toggle={() =>
                  select(
                    selection.includes(entry.id)
                      ? selection.filter((i) => i !== entry.id)
                      : [...selection, entry.id],
                  )
                }
                organization={items[entry.id]}
                onOpen={() => patch(entry.id, { opened: Date.now() })}
                grid={grid}
                loading={thumbnails.isPending}
                thumbnail={thumbnails.data?.find(
                  (t) => t.id === entry.id && t.revision === entry.revision,
                )}
              />
            ))}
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
        {rows &&
          !rows.length &&
          !library.isError &&
          (!library.data?.length && group === "all" && !isFiltered ? (
            <Starter />
          ) : (
            <ResourceState
              state="empty"
              title={
                group === "favorites" && !isFiltered
                  ? "No favorites yet"
                  : group === "recent" && !isFiltered
                    ? "No recently opened workflows"
                    : "No matching workflows"
              }
              description={
                group === "favorites" && !isFiltered
                  ? "Select the star on a workflow to keep it here."
                  : "Try a different search or collection."
              }
            >
              <Button
                variant="outline"
                onClick={() => {
                  setSearch("");
                  setGroup("all");
                  setCollection("all");
                  setStatus("all");
                  setTrigger("all");
                  setPage(1);
                }}
              >
                Clear filters
              </Button>
            </ResourceState>
          ))}
        {!!library.data?.length && (
          <footer className="mt-6 text-xs text-muted-foreground">
            <Link
              className="inline-flex items-center gap-1 hover:underline"
              href="/builder?workflow=order-starter"
            >
              Try the order fulfillment template <ArrowUpRight size={14} />
            </Link>
          </footer>
        )}
      </div>
    </>
  );
}

function Starter() {
  const draft = toDraft(orderStarter());
  return (
    <section className={styles.starter}>
      <div>
        <h2>Build your first workflow</h2>
        <p>
          Start from scratch or explore how a sample order moves through
          pricing, shipping and fulfillment.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button asChild>
            <Link href="/builder?workflow=new">
              <Plus />
              Start blank
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/templates">Browse templates</Link>
          </Button>
        </div>
      </div>
      <Link className={styles.diagram} href="/builder?workflow=order-starter">
        <WorkflowPreview nodes={draft.nodes} edges={draft.edges} />
        <span>
          Try {draft.name} <ArrowUpRight size={15} />
        </span>
      </Link>
    </section>
  );
}
