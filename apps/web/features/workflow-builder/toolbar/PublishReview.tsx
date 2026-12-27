import type { PlaygroundDraft, PlaygroundVersion } from "@workflow/contracts";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  Spinner,
} from "@workflow/ui";
import { CircleCheck, CloudUpload, TriangleAlert } from "lucide-react";
import { versionHistory, versionSnapshot } from "../../../lib/api/actions";
import { useApiQuery } from "../../../lib/query/useApi";
import { Changes } from "../../versions/Changes";
import { WorkflowPreview } from "./WorkflowPreview";

export function PublishReview({
  version,
  warnings = [],
  draft,
  close,
  publish,
}: {
  version: PlaygroundVersion;
  warnings?: import("../validation/diagnostics").Warning[];
  draft: PlaygroundDraft;
  close: () => void;
  publish: () => void;
}) {
  const history = useApiQuery(
    ["publish-review", version.id, version.revision],
    () => versionHistory(version.id),
    { gcTime: 0 },
  );
  const previous = history.data?.versions.find((v) => v.publishedAt);
  const base = useApiQuery(
    ["publish-base", version.id, previous?.id],
    () => versionSnapshot(version.id, previous?.id ?? ""),
    { enabled: !!previous, gcTime: 0 },
  );
  const stale =
    history.data && history.data.current.revision !== version.revision;
  const ready = history.isSuccess && !stale && (!previous || base.isSuccess);
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-[28rem] grid-rows-[auto_minmax(0,1fr)_auto]">
        <div className="px-5 pt-5 pb-3">
          <DialogTitle className="pr-6 text-base leading-6">
            Publish version {version.versionNo}?
          </DialogTitle>
          <DialogDescription className="mt-1 text-[13px] leading-5">
            Publishing locks this version. Future edits start a new draft.
          </DialogDescription>
        </div>
        <div className="min-w-0 overflow-y-auto px-5 pb-4 text-[13px]">
          <div className="overflow-hidden rounded-lg border">
            <div className="bg-muted/50 [background-image:radial-gradient(var(--border)_1px,transparent_1px)] [background-size:12px_12px]">
              <WorkflowPreview nodes={draft.nodes} edges={draft.edges} />
            </div>
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-t px-3 py-2">
              <strong className="font-medium [overflow-wrap:anywhere]">
                {draft.name}
              </strong>
              <span className="text-xs text-muted-foreground">
                {draft.nodes.length}{" "}
                {draft.nodes.length === 1 ? "node" : "nodes"} ·{" "}
                {draft.edges.length}{" "}
                {draft.edges.length === 1 ? "connection" : "connections"}
              </span>
            </div>
          </div>
          {warnings.length > 0 ? (
            <section className="mt-3">
              <h3 className="flex items-center gap-2 font-medium text-warning">
                <TriangleAlert size={16} />
                {warnings.length}{" "}
                {warnings.length === 1 ? "warning" : "warnings"}
              </h3>
              <ul className="mt-1 space-y-1 text-xs leading-5 [overflow-wrap:anywhere]">
                {warnings.map((w) => (
                  <li key={w.nodeId + w.message}>
                    <strong>
                      {draft.nodes.find((n) => n.id === w.nodeId)?.label ||
                        w.nodeId}
                    </strong>{" "}
                    {w.message}
                  </li>
                ))}
              </ul>
            </section>
          ) : (
            ready && (
              <p className="mt-3 flex items-center gap-2 text-xs text-success">
                <CircleCheck size={16} /> Graph checks passed
              </p>
            )
          )}
          {stale ? (
            <p role="alert" className="mt-3 text-destructive">
              This workflow changed. Reopen it to review the latest version.
            </p>
          ) : history.error || base.error ? (
            <p role="alert" className="mt-3 text-destructive">
              Could not load the previous version. Close and try again.
            </p>
          ) : !ready ? (
            <p
              role="status"
              className="mt-3 flex items-center gap-2 text-muted-foreground"
            >
              <Spinner /> Checking versions…
            </p>
          ) : previous && base.data ? (
            <div className="mt-4">
              <h3 className="font-medium">
                Changes since v{previous.versionNo}
              </h3>
              <Changes before={base.data} after={draft} />
            </div>
          ) : null}
        </div>
        <div className="flex flex-wrap justify-end gap-2 border-t bg-muted/30 px-5 py-3">
          <Button variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button disabled={!ready} onClick={publish}>
            <CloudUpload aria-hidden="true" /> Publish version{" "}
            {version.versionNo}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
