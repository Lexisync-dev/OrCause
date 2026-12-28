"use client";
import { useInfiniteQuery } from "@tanstack/react-query";
import type { WorkspaceRun } from "@workflow/contracts";
import {
  Button,
  motionPresets,
  PageControls,
  PageHeader,
  ResourceState,
  toast,
} from "@workflow/ui";
import { motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { workspaceRuns } from "../../lib/api/actions";
import { unwrap } from "../../lib/query/client";
import { useCredentials, useDependencies } from "../../lib/query/resources";
import { displayTime, usePreferences } from "../../lib/stores/preferences";
import { ExecutionDetails } from "../executions/ExecutionDetails";
import { notices, readIds } from "./notices";

const key = "workflow:read-notices:v1";
export default function Notifications() {
  const reduced = useReducedMotion();
  const [read, mark] = useState<string[]>([]);
  const [only, filter] = useState(false);
  const [selected, select] = useState<WorkspaceRun>();
  const zone = usePreferences((s) => s.zone);
  useEffect(() => {
    function load() {
      try {
        mark(readIds(localStorage.getItem(key)));
      } catch {
        mark([]);
      }
    }
    load();
    window.addEventListener("storage", load);
    return () => window.removeEventListener("storage", load);
  }, []);
  function store(ids: string[]) {
    const next = [...new Set(ids)].slice(-1000);
    mark(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      toast.error("Read status will reset on reload.");
    }
  }
  const feed = useInfiniteQuery({
    queryKey: ["workspace-runs", "notifications"],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => unwrap(workspaceRuns({ before: pageParam })),
    getNextPageParam: (p) => p.next,
    refetchInterval: 30000,
    gcTime: 0,
  });
  const credentials = useCredentials({
    refetchOnMount: "always",
  });
  const refs = useDependencies({
    refetchOnMount: "always",
  });
  const items = notices(
    feed.data?.pages.flatMap((p) => p.runs) ?? [],
    credentials.data?.credentials ?? [],
    refs.data ?? [],
    Date.now(),
  );
  const seen = new Set(read);
  const unread = items.filter((n) => !seen.has(n.id));
  const visible = only ? unread : items;
  const loading = feed.isPending || refs.isPending || credentials.isPending;
  return (
    <>
      <PageHeader
        title="Notifications"
        description="Run history and reminders. Read status is saved in this browser."
      >
        <label className="text-sm">
          <input
            type="checkbox"
            checked={only}
            onChange={() => filter(!only)}
          />{" "}
          Unread ({unread.length})
        </label>
        <Button
          variant="outline"
          disabled={!unread.length}
          onClick={() => store([...read, ...unread.map((n) => n.id)])}
        >
          Mark loaded as read
        </Button>
      </PageHeader>
      {[feed, credentials, refs].some((q) => q.error) ? (
        <ResourceState state="error" title="Some notifications could not load.">
          <Button
            variant="outline"
            onClick={() => {
              void feed.refetch();
              void credentials.refetch();
              void refs.refetch();
            }}
          >
            Retry
          </Button>
        </ResourceState>
      ) : (
        !visible.length && (
          <ResourceState
            state={loading ? "loading" : "empty"}
            title={
              loading
                ? "Loading notifications…"
                : "No matching notifications in the loaded history."
            }
          />
        )
      )}
      <div className="divide-y overflow-hidden rounded-lg border bg-card empty:hidden">
        {visible.map((n) => {
          const done = seen.has(n.id);
          const visit = () => {
            store([...read, n.id]);
            if (n.run) select(n.run);
          };
          const content = (
            <>
              <span className={done ? "font-normal" : "font-semibold"}>
                {n.title}
              </span>
              <span
                className={
                  n.attention
                    ? "block text-destructive"
                    : "block text-muted-foreground"
                }
              >
                {n.detail}
              </span>
              {n.run && (
                <small>
                  {displayTime(n.run.finishedAt ?? n.run.queuedAt, zone)} · v
                  {n.run.versionNo}
                </small>
              )}
            </>
          );
          return (
            <article
              className="flex items-center gap-3 px-4 py-4 text-sm hover:bg-muted/50 wrap-anywhere"
              key={n.id}
            >
              <motion.span
                aria-hidden
                initial={false}
                animate={{ scale: done ? 0 : 1, opacity: done ? 0 : 1 }}
                transition={
                  reduced
                    ? motionPresets.instant
                    : done
                      ? motionPresets.exit
                      : motionPresets.feedback
                }
                className="size-2 shrink-0 rounded-full bg-execution-active"
              />
              {n.href ? (
                <Link className="flex-1" href={n.href} onClick={visit}>
                  {content}
                </Link>
              ) : (
                <button
                  type="button"
                  className="flex-1 text-left"
                  onClick={visit}
                >
                  {content}
                </button>
              )}
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  store(
                    done ? read.filter((id) => id !== n.id) : [...read, n.id],
                  )
                }
              >
                {done ? "Mark unread" : "Mark read"}
              </Button>
            </article>
          );
        })}
      </div>
      {feed.hasNextPage && (
        <PageControls
          label="Notification history"
          loaded={feed.data?.pages.reduce((n, p) => n + p.runs.length, 0) ?? 0}
          moreLabel="Older runs"
          busy={feed.isFetching}
          onMore={() => void feed.fetchNextPage()}
        />
      )}
      {selected && (
        <ExecutionDetails run={selected} close={() => select(undefined)} />
      )}
    </>
  );
}
