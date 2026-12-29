"use client";
import type { NoticeAction } from "@workflow/contracts";
import {
  Button,
  PageHeader,
  ResourceState,
  Sheet,
  SheetContent,
  SheetTitle,
  SheetTrigger,
  toast,
} from "@workflow/ui";
import { Bell, Mail, MailOpen, Settings2, X } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import { changeNotification, notificationFeed } from "../../lib/api/actions";
import { useApiMutation, useApiQuery } from "../../lib/query/useApi";
import { usePreferences } from "../../lib/stores/preferences";
import { destination, grouped } from "./notices";

const labels = { error: "Issues", warning: "Review", info: "Activity" };
function useFeed(page = 0, only = false, poll = false) {
  return useApiQuery(
    ["notifications", page, only],
    () => notificationFeed(page, only),
    { refetchInterval: poll ? 30000 : false, refetchOnWindowFocus: true },
  );
}
export function NotificationBell() {
  const [open, set] = useState(false);
  const prefs = usePreferences((s) => s.inbox);
  const { data } = useFeed(0, false, true);
  const count =
    (prefs === "off"
      ? 0
      : prefs === "important"
        ? data?.important
        : data?.unread) ?? 0;
  return (
    <Sheet open={open} onOpenChange={set}>
      <SheetTrigger asChild>
        <Button
          className="relative"
          size="icon-sm"
          variant="ghost"
          aria-label={
            prefs === "off"
              ? "Open notifications"
              : `Open notifications, ${count} unread${prefs === "important" ? " requiring attention" : ""}`
          }
        >
          <Bell />
          {count > 0 && (
            <span className="absolute -right-1 -top-1 rounded-full px-1 text-[10px] leading-4 bg-primary text-primary-foreground">
              {count > 99 ? "99+" : count}
            </span>
          )}
        </Button>
      </SheetTrigger>
      <SheetContent className="w-full sm:max-w-md p-5 overflow-y-auto">
        <SheetTitle>Notifications</SheetTitle>
        <Inbox close={() => set(false)} />
        <Link
          href="/notifications"
          onClick={() => set(false)}
          className="text-sm underline"
        >
          View full inbox
        </Link>
      </SheetContent>
    </Sheet>
  );
}
export default function Notifications() {
  return (
    <>
      <PageHeader
        title="Notifications"
        description="Run updates and reminders shared across this workspace."
      />
      <Inbox />
    </>
  );
}
function Inbox({ close }: { close?: () => void }) {
  const [only, filter] = useState(false);
  const [page, go] = useState(0);
  const { data, isPending, error, refetch } = useFeed(
    page,
    only,
    page > 0 || only,
  );
  const zone = usePreferences((s) => s.zone);
  const reduced = useReducedMotion();
  const mutation = useApiMutation(changeNotification, [["notifications"]]);
  function change(action: NoticeAction, id?: string) {
    mutation.mutate([action, id], {
      onError: () => toast.error("Could not update notifications."),
      onSuccess: () => {
        if (action === "all") go(0);
        else if (
          page &&
          data?.items.length === 1 &&
          (only || action === "dismiss")
        )
          go(page - 1);
      },
    });
  }
  return (
    <section aria-label="Notification inbox" className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          variant={only ? "secondary" : "outline"}
          aria-pressed={only}
          onClick={() => {
            go(0);
            filter(!only);
          }}
        >
          Unread ({data?.unread ?? "…"})
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={!data?.unread || mutation.isPending}
          onClick={() => change("all")}
        >
          Mark all as read
        </Button>
        <Link
          aria-label="Notification preferences"
          onClick={close}
          className="ml-auto p-2 hover:bg-muted rounded"
          href="/settings?section=notifications"
        >
          <Settings2 size={16} />
        </Link>
      </div>
      {error ? (
        <ResourceState state="error" title="Notifications unavailable">
          <Button onClick={() => void refetch()}>Retry</Button>
        </ResourceState>
      ) : !data?.items.length ? (
        <ResourceState
          state={isPending ? "loading" : "empty"}
          title={
            isPending
              ? "Loading notifications…"
              : page
                ? "No older notifications"
                : "You’re caught up"
          }
        />
      ) : (
        grouped(data.items, zone).map(({ day, severity, rows }) => (
          <section key={day + severity}>
            <h3 className="text-xs text-muted-foreground mb-2 flex items-center gap-2">
              <span
                className={
                  severity === "error"
                    ? "text-destructive"
                    : severity === "warning"
                      ? "text-warning"
                      : ""
                }
              >
                {labels[severity]}
              </span>{" "}
              · {day}
            </h3>
            <div className="divide-y rounded-lg border bg-card">
              {rows.map((n) => (
                <article
                  key={n.id}
                  className="flex items-center gap-1 p-2 text-sm hover:bg-muted/50"
                >
                  <motion.span
                    aria-hidden
                    initial={false}
                    animate={{ scale: n.read ? 0 : 1 }}
                    transition={{ duration: reduced ? 0 : 0.15 }}
                    className="mx-1 size-1.5 shrink-0 rounded-full bg-execution-active"
                  />
                  <Link
                    prefetch={false}
                    href={destination(n)}
                    className="min-w-0 flex-1 py-1 wrap-anywhere"
                    onClick={() => {
                      // Opening a review should not clear it for other reviewers.
                      if (!n.read && !n.id.startsWith("approval:"))
                        change("read", n.id);
                      close?.();
                    }}
                  >
                    <span
                      className={
                        n.read ? "text-muted-foreground" : "font-semibold"
                      }
                    >
                      {n.title}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {n.detail} ·{" "}
                      {new Date(n.at).toLocaleTimeString(undefined, {
                        timeZone: zone || undefined,
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </Link>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    title={n.read ? "Mark unread" : "Mark read"}
                    aria-label={n.read ? "Mark unread" : "Mark read"}
                    disabled={mutation.isPending}
                    onClick={() => change(n.read ? "unread" : "read", n.id)}
                  >
                    {n.read ? <Mail /> : <MailOpen />}
                  </Button>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    title="Dismiss"
                    aria-label="Dismiss notification"
                    disabled={mutation.isPending}
                    onClick={() => change("dismiss", n.id)}
                  >
                    <X />
                  </Button>
                </article>
              ))}
            </div>
          </section>
        ))
      )}
      {(page > 0 || (data?.total ?? 0) > 40) && (
        <div className="flex justify-between">
          <Button
            variant="outline"
            disabled={!page || isPending}
            onClick={() => go(page - 1)}
          >
            Newer
          </Button>
          <Button
            variant="outline"
            disabled={(page + 1) * 40 >= (data?.total ?? 0)}
            onClick={() => go(page + 1)}
          >
            Older
          </Button>
        </div>
      )}
    </section>
  );
}
