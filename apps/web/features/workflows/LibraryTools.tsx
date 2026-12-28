import type { LibraryChange, PlaygroundEntry } from "@workflow/contracts";
import {
  Button,
  Choice,
  ChoiceOption,
  CollectionButton,
  Input,
  ResourceState,
  toast,
} from "@workflow/ui";
import {
  Archive,
  Bookmark,
  ChevronDown,
  ChevronRight,
  Folder,
  FolderOpen,
  Tags,
  X,
} from "lucide-react";
import { useId, useState } from "react";
import { useContentTransition } from "../../components/shared/useContentTransition";
import { archivedWorkflows, changeLibrary } from "../../lib/api/actions";
import { apiMessage } from "../../lib/query/client";
import { useApiMutation, useApiQuery } from "../../lib/query/useApi";
import type { Organization } from "./library";
import { firstView, folderPaths, type useLibraryViews } from "./views";

export const dragKey = "application/x-workflow-library";
export function LibraryTools({
  entries,
  items,
  selection,
  select,
  viewState,
  resetPage,
  visible,
}: {
  entries: PlaygroundEntry[];
  items: Record<string, Organization>;
  selection: string[];
  select: (ids: string[]) => void;
  viewState: ReturnType<typeof useLibraryViews>;
  resetPage: () => void;
  visible: string[];
}) {
  const indicator = useId();
  const [tab, show] = useState("Folders");
  const [closed, fold] = useState<string[]>([]);
  const [value, type] = useState("");
  const [tag, pick] = useState("");
  const { view, saved, update, save, forget } = viewState;
  const archive = useApiQuery(["archived"], archivedWorkflows, {
    enabled: tab === "Archived",
  });
  const mutation = useApiMutation(changeLibrary, [
    ["workflows"],
    ["archived"],
    ["dependencies"],
    ["notifications"],
    ["credentials"],
    ["workspace-runs"],
    ["workspace-search"],
  ]);
  const selected = entries.filter((e) => selection.includes(e.id));
  const paths = folderPaths(entries.map((e) => items[e.id]?.folder ?? ""));
  const labels = [
    ...new Set(entries.flatMap((e) => items[e.id]?.tags ?? [])),
  ].sort();
  const scope = useContentTransition<HTMLDivElement>(tab);
  function change(request: LibraryChange) {
    if (mutation.isPending) return;
    if (request.entries.length > 500) {
      toast.warning("Choose at most 500 workflows.");
      return;
    }
    mutation.mutate([request], {
      onSuccess: ({ changed }) => {
        select([]);
        type("");
        pick("");
        toast.success(`Updated ${changed} workflow${changed === 1 ? "" : "s"}`);
      },
      onError: (e) =>
        toast.error(apiMessage(e, "Could not change the library.")),
    });
  }
  function organize(
    rows: PlaygroundEntry[],
    patch: (org: Organization) => Organization,
  ) {
    if (!rows.length) return;
    change({
      action: "organize",
      entries: rows.map(({ id, revision, organization }) => {
        const old = items[id] ?? {};
        return {
          id,
          revision,
          organization: {
            revision: organization?.revision ?? 0,
            tags: old.tags ?? [],
            favorite: !!old.favorite,
            folder: old.folder ?? "",
            ...patch(old),
          },
        };
      }),
    });
  }
  function move(path: string, rows = selected) {
    organize(rows, () => ({ folder: path }));
  }
  function browse(path: string) {
    update({ collection: path ? `folder:${path}` : "all", group: "all" });
    resetPage();
  }
  const matching = entries.filter((e) => items[e.id]?.tags?.includes(tag));
  return (
    <section
      aria-label="Organize library"
      className="rounded-lg border bg-card mb-4 text-sm"
    >
      <div className="flex gap-5 mx-4 overflow-x-auto border-b [scrollbar-width:none]">
        {(
          [
            ["Folders", Folder],
            ["Tags", Tags],
            ["Views", Bookmark],
            ["Archived", Archive],
          ] as const
        ).map(([key, Icon]) => (
          <CollectionButton
            key={key}
            active={tab === key}
            indicator={indicator}
            onClick={() => {
              show(key);
              type("");
            }}
          >
            <Icon size={15} />
            {key}
          </CollectionButton>
        ))}
      </div>
      <div ref={scope} className="grid gap-3 p-4">
        {tab === "Folders" && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="max-h-48 overflow-auto sm:border-r sm:pr-4">
              {["", ...paths].map((path) => {
                if (path && closed.some((c) => path.startsWith(`${c}/`)))
                  return null;
                const Icon = closed.includes(path) ? ChevronRight : ChevronDown;
                const active =
                  view.collection === (path ? `folder:${path}` : "all");
                const Mark = active ? FolderOpen : Folder;
                return (
                  <div
                    className="flex items-center"
                    key={path}
                    style={{
                      paddingLeft: Math.min(8, path.split("/").length - 1) * 12,
                    }}
                  >
                    {path && paths.some((p) => p.startsWith(`${path}/`)) ? (
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label={`Toggle ${path}`}
                        aria-expanded={!closed.includes(path)}
                        onClick={() =>
                          fold(
                            closed.includes(path)
                              ? closed.filter((c) => c !== path)
                              : [...closed, path],
                          )
                        }
                      >
                        <Icon />
                      </Button>
                    ) : (
                      <span className="w-8 shrink-0" />
                    )}
                    <Button
                      size="sm"
                      className="flex-1 min-w-0 justify-start data-[over=true]:ring-2 data-[over=true]:ring-ring"
                      aria-pressed={active}
                      variant={active ? "secondary" : "ghost"}
                      title={path || "All folders"}
                      onClick={() => browse(path)}
                      onDragOver={(e) => {
                        if (e.dataTransfer.types.includes(dragKey)) {
                          e.preventDefault();
                          e.currentTarget.dataset.over = "true";
                        }
                      }}
                      onDragLeave={(e) => {
                        delete e.currentTarget.dataset.over;
                      }}
                      onDrop={(e) => {
                        delete e.currentTarget.dataset.over;
                        const id = e.dataTransfer.getData(dragKey);
                        if (!id) return;
                        e.preventDefault();
                        move(
                          path,
                          selection.includes(id)
                            ? selected
                            : entries.filter((e) => e.id === id),
                        );
                      }}
                    >
                      <Mark />
                      <span className="truncate">
                        {path.split("/").pop() || "All folders"}
                      </span>
                    </Button>
                  </div>
                );
              })}
            </div>
            <div className="space-y-2">
              <label htmlFor="folder-path" className="block font-medium">
                Move to folder
              </label>
              <p className="text-xs text-muted-foreground">
                Drop workflows on a folder or enter a path below.
              </p>
              <Input
                id="folder-path"
                aria-label="Destination folder"
                placeholder="Operations/Orders"
                maxLength={60}
                value={value}
                onChange={(e) => type(e.target.value)}
              />
              <Button
                size="sm"
                disabled={
                  !selected.length || !value.trim() || mutation.isPending
                }
                onClick={() =>
                  move(
                    value
                      .split("/")
                      .map((p) => p.trim())
                      .filter(Boolean)
                      .join("/"),
                  )
                }
              >
                Move selected
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={!selected.length || mutation.isPending}
                onClick={() => move("")}
              >
                Move to root
              </Button>
            </div>
          </div>
        )}
        {tab === "Tags" && (
          <>
            <div className="flex flex-wrap gap-2">
              <Choice
                aria-label="Manage tag"
                className="w-48"
                value={tag}
                onValueChange={pick}
              >
                <ChoiceOption value="">Choose existing tag</ChoiceOption>
                {labels.map((t) => (
                  <ChoiceOption key={t} value={t}>
                    {t}
                  </ChoiceOption>
                ))}
              </Choice>
              <Input
                aria-label="New tag"
                placeholder="New tag"
                value={value}
                maxLength={60}
                className="sm:w-48"
                onChange={(e) => type(e.target.value)}
              />
              <Button
                variant="outline"
                disabled={!selected.length || !value.trim()}
                onClick={() =>
                  organize(selected, (o) => ({
                    tags: [...new Set([...(o.tags ?? []), value.trim()])],
                  }))
                }
              >
                Tag selected
              </Button>
            </div>
            {!!matching.length && (
              <div className="flex flex-wrap gap-2 items-center text-xs">
                {matching.length} workflows
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!value.trim()}
                  onClick={() => {
                    if (
                      window.confirm(
                        `Rename “${tag}” on ${matching.length} workflows?`,
                      )
                    )
                      organize(matching, (o) => ({
                        tags:
                          o.tags?.map((t) => (t === tag ? value.trim() : t)) ??
                          [],
                      }));
                  }}
                >
                  Rename everywhere
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    if (
                      window.confirm(
                        `Remove “${tag}” from ${matching.length} workflows?`,
                      )
                    )
                      organize(matching, (o) => ({
                        tags: o.tags?.filter((t) => t !== tag) ?? [],
                      }));
                  }}
                >
                  Remove everywhere
                </Button>
              </div>
            )}
          </>
        )}
        {tab === "Views" && (
          <>
            <div className="flex gap-2">
              <Input
                aria-label="View name"
                placeholder="Name these filters"
                value={value}
                maxLength={60}
                onChange={(e) => type(e.target.value)}
              />
              <Button
                disabled={!value.trim()}
                onClick={() => {
                  save(value);
                  type("");
                }}
              >
                Save view
              </Button>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  update(firstView);
                  resetPage();
                }}
              >
                Reset view
              </Button>
              {saved.map((v) => (
                <span className="flex items-center" key={v.name}>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      update(v);
                      resetPage();
                    }}
                  >
                    {v.name}
                  </Button>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={`Forget ${v.name}`}
                    onClick={() => forget(v.name)}
                  >
                    <X />
                  </Button>
                </span>
              ))}
            </div>
          </>
        )}
        {tab === "Archived" && (
          <div className="max-h-60 overflow-auto divide-y">
            {archive.error ? (
              <Button onClick={() => void archive.refetch()}>
                Retry archive
              </Button>
            ) : !archive.data?.length ? (
              <ResourceState
                state={archive.isPending ? "loading" : "empty"}
                title={
                  archive.isPending ? "Loading archive…" : "Archive is empty"
                }
              />
            ) : (
              archive.data.map(({ id, name, revision, archivedAt }) => (
                <div className="flex gap-2 items-center py-2" key={id}>
                  <span className="truncate mr-auto">{name}</span>
                  <small>{new Date(archivedAt).toLocaleDateString()}</small>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={mutation.isPending}
                    onClick={() =>
                      change({ action: "restore", entries: [{ id, revision }] })
                    }
                  >
                    Restore
                  </Button>
                </div>
              ))
            )}
          </div>
        )}
      </div>
      {tab !== "Archived" && (
        <div className="flex flex-wrap items-center gap-2 px-3 py-2 border-t rounded-b-lg bg-muted/30 text-xs">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => select([...new Set([...selection, ...visible])])}
          >
            Select page
          </Button>
          {selected.length} selected
          {!!selected.length && (
            <>
              <Button variant="ghost" size="sm" onClick={() => select([])}>
                Clear
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={mutation.isPending}
                onClick={() => organize(selected, () => ({ favorite: true }))}
              >
                Favorite selected
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={mutation.isPending}
                onClick={() => {
                  if (
                    window.confirm(
                      `Archive ${selected.length} workflows? Their versions and history will be hidden until restored.`,
                    )
                  )
                    change({
                      action: "archive",
                      entries: selected.map(({ id, revision }) => ({
                        id,
                        revision,
                      })),
                    });
                }}
              >
                Archive selected
              </Button>
            </>
          )}
        </div>
      )}
    </section>
  );
}
