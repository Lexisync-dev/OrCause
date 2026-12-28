import { useQueryClient } from "@tanstack/react-query";
import type { WorkspaceRun } from "@workflow/contracts";
import {
  Button,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  StatusBadge,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  toast,
  useOverlayMotion,
} from "@workflow/ui";
import { ChartGantt, ExternalLink, ListTree, PlayCircle } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useContentTransition } from "../../components/shared/useContentTransition";
import {
  cancelRun,
  inspectRun,
  rerunWorkflow,
  retryDelivery,
  retryFailedRun,
} from "../../lib/api/actions";
import { isActiveStatus } from "../../lib/executions/run-state";
import { apiMessage } from "../../lib/query/client";
import { workflowKeys } from "../../lib/query/keys";
import { useApiMutation, useApiQuery } from "../../lib/query/useApi";
import { RunInspector } from "../workflow-builder/execution-panel/RunHistory";
import s from "./center.module.css";
import { Playback } from "./Playback";
import { RunTimeline } from "./RunTimeline";
import { CopyLink } from "./ViewTools";
import { viewUrl } from "./views";

export function ExecutionDetails({
  run,
  close,
}: {
  run: Pick<WorkspaceRun, "id" | "workflowId" | "workflowName"> & {
    versionNo?: number;
  };
  close: () => void;
}) {
  const overlay = useOverlayMotion("sheet", close);
  const [id, select] = useState(run.id);
  const [tab, setTab] = useState("details");
  const panel = useContentTransition<HTMLDivElement>(tab);
  const [width, resize] = useState(720);
  const maxWidth = () => Math.min(1100, window.innerWidth);
  const adjust = (value: number) =>
    resize(Math.max(420, Math.min(maxWidth(), value)));
  const workflow = run.workflowId;
  const client = useQueryClient();
  const detail = useApiQuery(
    workflowKeys.detail(workflow, id),
    () => inspectRun(workflow, id),
    {
      gcTime: 0,
      refetchInterval: (q) =>
        isActiveStatus(q.state.data?.status) ? 2000 : false,
    },
  );
  const replayVersion =
    detail.data &&
    !isActiveStatus(detail.data.status) &&
    detail.data.nodes.some((node) => node.attempts.length)
      ? detail.data.versionId
      : undefined;
  const cancel = useApiMutation(cancelRun);
  const retry = useApiMutation(retryFailedRun);
  const rerun = useApiMutation(rerunWorkflow);
  const delivery = useApiMutation(retryDelivery);
  const pending = cancel.isPending
    ? "cancel"
    : rerun.isPending
      ? "rerun"
      : retry.isPending || delivery.isPending
        ? "retry"
        : null;
  async function submit(action: "cancel" | "retry" | "rerun", input?: string) {
    const current = detail.data;
    if (!current || pending || current.id !== id) return;
    try {
      if (action === "cancel") {
        await cancel.mutateAsync([workflow, id]);
        toast.success("Run cancelled");
      } else {
        const result =
          action === "rerun"
            ? await rerun.mutateAsync([workflow, id, input])
            : current.status === "queued"
              ? await delivery.mutateAsync([id])
              : await retry.mutateAsync([workflow, id]);
        if (!result.dispatched)
          toast.warning("Run queued. Check delivery before retrying.");
        select(result.runId);
      }
    } catch (error) {
      toast.error(
        apiMessage(
          error,
          "Could not confirm this action. Check run status before trying again.",
        ),
      );
    } finally {
      void client.invalidateQueries({ queryKey: ["workspace-runs"] });
      void client.invalidateQueries({ queryKey: ["analytics"] });
      void client.invalidateQueries({
        queryKey: workflowKeys.history(workflow),
      });
      void detail.refetch();
    }
  }
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open && !pending) overlay.dismiss();
      }}
    >
      <SheetContent
        {...overlay.contentProps}
        className="gap-0 sm:max-w-none [--line:var(--border)]"
        style={{
          ...overlay.contentProps.style,
          width: `min(100vw, ${width}px)`,
        }}
        showCloseButton={!pending}
      >
        <hr
          tabIndex={0}
          aria-label="Resize execution details"
          aria-orientation="vertical"
          aria-valuenow={width}
          aria-valuemin={420}
          aria-valuemax={1100}
          className={s.resize}
          onPointerDown={(event) =>
            event.currentTarget.setPointerCapture(event.pointerId)
          }
          onPointerMove={(event) => {
            if (event.currentTarget.hasPointerCapture(event.pointerId))
              adjust(window.innerWidth - event.clientX);
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
              event.preventDefault();
              adjust(
                Math.min(width, maxWidth()) +
                  (event.key === "ArrowLeft" ? 32 : -32),
              );
            }
          }}
        />
        <div className="px-5 pt-4 pb-2">
          <div className="flex items-center gap-3 pr-9">
            <SheetTitle className="truncate text-lg" title={run.workflowName}>
              {run.workflowName}
            </SheetTitle>
            {detail.data && (
              <StatusBadge status={detail.data.status} variant="inline" />
            )}
          </div>
          <SheetDescription asChild>
            <div className="mt-1 flex flex-wrap items-center gap-1 text-xs">
              <span title={id}>
                Run {id.slice(0, 8)} · v
                {detail.data?.versionNo ?? run.versionNo ?? "…"}
              </span>
              <CopyLink
                path={viewUrl({
                  filters: {},
                  run: { id, workflowId: workflow },
                })}
                label="Copy run link"
              />
              <Button
                asChild
                size="sm"
                variant="ghost"
                className="ml-auto text-xs"
              >
                <Link href={`/builder?workflow=${workflow}`}>
                  Open builder
                  <ExternalLink />
                </Link>
              </Button>
            </div>
          </SheetDescription>
        </div>
        <Tabs
          value={tab}
          onValueChange={setTab}
          className="min-h-0 flex-1 gap-0"
        >
          <TabsList
            aria-label="Run views"
            variant="line"
            className="ml-3 shrink-0"
          >
            <TabsTrigger value="details">
              <ListTree />
              Details
            </TabsTrigger>
            <TabsTrigger value="timeline">
              <ChartGantt />
              Timeline
            </TabsTrigger>
            {replayVersion && (
              <TabsTrigger value="playback">
                <PlayCircle />
                Replay
              </TabsTrigger>
            )}
          </TabsList>
          <div
            ref={panel}
            className="min-h-0 flex-1 overflow-auto border-t p-4"
          >
            {detail.isPending && <p role="status">Loading execution…</p>}
            {detail.error && (
              <p role="alert">
                {apiMessage(detail.error, "Could not refresh this execution.")}
              </p>
            )}
            {detail.data && (
              <>
                <TabsContent value="timeline">
                  <RunTimeline run={detail.data} now={detail.dataUpdatedAt} />
                </TabsContent>
                {replayVersion && (
                  <TabsContent value="playback">
                    <Playback
                      inline
                      key={`play-${id}`}
                      run={{
                        workflowId: workflow,
                        versionId: replayVersion,
                      }}
                      detail={detail.data}
                    />
                  </TabsContent>
                )}
                <TabsContent
                  forceMount
                  value="details"
                  className="data-[state=inactive]:hidden"
                >
                  <RunInspector
                    embedded
                    key={id}
                    run={detail.data}
                    pending={pending}
                    onCancel={() => void submit("cancel")}
                    onDispatch={(_, action, text) => void submit(action, text)}
                  />
                </TabsContent>
              </>
            )}
          </div>
        </Tabs>
      </SheetContent>
    </Sheet>
  );
}
