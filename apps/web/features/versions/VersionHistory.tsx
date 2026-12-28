"use client";

import {
  Button,
  Choice,
  ChoiceOption,
  motionPresets,
  PageHeader,
  ResourceState,
} from "@workflow/ui";
import { motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useId, useState } from "react";
import { useContentTransition } from "../../components/shared/useContentTransition";
import {
  saveWorkflow,
  versionHistory,
  versionSnapshot,
} from "../../lib/api/actions";
import { apiMessage } from "../../lib/query/client";
import { useApiMutation, useApiQuery } from "../../lib/query/useApi";
import { Changes } from "./Changes";
import { restoreDraft } from "./restore";

export function VersionHistory({
  workflowId,
  targetVersion,
  targetNode,
}: {
  workflowId: string;
  targetVersion?: number;
  targetNode?: string;
}) {
  const [selection, select] = useState("");
  const history = useApiQuery(["versions", workflowId], () =>
    versionHistory(workflowId),
  );
  const current = history.data?.current;
  const requested = history.data?.versions.find(
    (v) => v.versionNo === targetVersion,
  );
  const selected = selection || requested?.id || current?.versionId || "";
  const snapshot = useApiQuery(
    ["version", workflowId, selected, current?.revision],
    () => versionSnapshot(workflowId, selected),
    { enabled: !!selected, gcTime: 0 },
  );
  const restore = useApiMutation(saveWorkflow, [
    ["workflows"],
    ["versions", workflowId],
  ]);
  const [base, setBase] = useState("");
  const compare = useApiQuery(
    ["version", workflowId, base, current?.revision],
    () => versionSnapshot(workflowId, base),
    { enabled: !!base, gcTime: 0 },
  );
  const indicator = useId();
  const reduced = useReducedMotion();
  const data = snapshot.data;
  const linked = data?.nodes.find((n) => n.id === targetNode);
  const details = useContentTransition<HTMLElement>(
    data ? selected : undefined,
  );
  if (history.error)
    return (
      <ResourceState
        state="error"
        title={apiMessage(history.error, "Could not load version history.")}
      />
    );
  if (!current)
    return <ResourceState state="loading" title="Loading versions…" />;
  return (
    <>
      <PageHeader title={current.name} description="Version history">
        <Button asChild variant="outline">
          <Link href={`/builder?workflow=${workflowId}`}>Open builder</Link>
        </Button>
      </PageHeader>
      <div className="grid gap-5 md:grid-cols-[240px_minmax(0,1fr)]">
        <motion.nav
          layoutScroll
          aria-label="Workflow versions"
          className="flex gap-1 overflow-auto md:max-h-[70dvh] md:flex-col"
        >
          {history.data?.versions.map((v) => (
            <button
              type="button"
              key={v.id}
              aria-current={selected === v.id}
              disabled={restore.isPending}
              onClick={() => {
                restore.reset();
                setBase("");
                select(v.id);
              }}
              className="relative isolate shrink-0 rounded-lg p-3 text-left text-sm hover:bg-muted"
            >
              {selected === v.id && (
                <motion.span
                  aria-hidden
                  className="pointer-events-none absolute inset-0 -z-10 rounded-lg bg-secondary"
                  layoutId={reduced ? undefined : indicator}
                  transition={motionPresets.layout}
                />
              )}
              v{v.versionNo} · {v.publishedAt ? "Published" : "Draft"}
              <span className="block text-xs text-muted-foreground">
                {new Date(v.publishedAt ?? v.createdAt).toLocaleString()}
              </span>
            </button>
          ))}
        </motion.nav>
        <section ref={details} className="rounded-xl border bg-card p-5">
          {targetVersion !== undefined && !requested && (
            <p role="alert">
              Linked version unavailable. Showing the current selection.
            </p>
          )}
          {data && targetNode && requested?.id === selected && (
            <div className="mb-3 rounded-md border bg-muted p-3 text-sm">
              {linked ? (
                <>
                  <strong>{linked.label || linked.id}</strong> · {linked.kind} ·{" "}
                  {linked.id}
                  <p className="text-xs text-muted-foreground">
                    Referenced by version {data.versionNo}. This snapshot is
                    read-only.
                  </p>
                </>
              ) : (
                "Node unavailable in this version."
              )}
            </div>
          )}
          {snapshot.isPending && (
            <ResourceState state="loading" title="Loading snapshot…" />
          )}
          {snapshot.error && (
            <p role="alert">
              {apiMessage(snapshot.error, "Could not load snapshot.")}
            </p>
          )}
          {data && (
            <>
              <h2 className="font-medium">Version {data.versionNo}</h2>
              <p className="mb-5 text-sm text-muted-foreground">
                {data.nodes.length} nodes · {data.edges.length} connections ·{" "}
                {data.annotations?.length ?? 0} annotations
              </p>
              {data.published &&
                (current.revision !== data.revision ? (
                  <p role="alert">
                    Workflow changed. Reload this page before restoring.
                  </p>
                ) : (
                  <Button
                    size="sm"
                    className="mb-4"
                    disabled={restore.isPending || restore.isSuccess}
                    onClick={() => {
                      const message = current.published
                        ? "Create a new draft"
                        : "Replace the current unpublished draft";
                      if (
                        !window.confirm(
                          `${message} with version ${data.versionNo}? Published versions will stay unchanged.`,
                        )
                      )
                        return;
                      restore.mutate(
                        [
                          restoreDraft(current, data),
                          { id: current.id, revision: current.revision },
                        ],
                        {
                          onSuccess: () =>
                            window.location.assign(
                              `/builder?workflow=${current.id}`,
                            ),
                        },
                      );
                    }}
                  >
                    {restore.isPending ? "Restoring…" : "Restore as draft"}
                  </Button>
                ))}
              {restore.error && (
                <p role="alert">
                  {apiMessage(
                    restore.error,
                    "Could not restore this version. Reload to check your draft.",
                  )}
                </p>
              )}
              <div className="my-4">
                <Choice
                  aria-label="Compare against"
                  value={base}
                  onValueChange={(chosenValue) => setBase(chosenValue)}
                >
                  <ChoiceOption value="">Compare against…</ChoiceOption>
                  {history.data?.versions
                    .filter((v) => v.id !== selected)
                    .map((v) => (
                      <ChoiceOption key={v.id} value={v.id}>
                        Version {v.versionNo}
                      </ChoiceOption>
                    ))}
                </Choice>
                {base &&
                  (compare.data ? (
                    <>
                      <h3 className="mt-4 text-sm font-medium">
                        Changes from v{compare.data.versionNo} to v
                        {data.versionNo}
                      </h3>
                      <Changes before={compare.data} after={data} />
                    </>
                  ) : (
                    <p>
                      {compare.error
                        ? "Could not load comparison."
                        : "Loading comparison…"}
                    </p>
                  ))}
              </div>
              <ul className="divide-y">
                {data.nodes.map((n) => (
                  <li
                    key={n.id}
                    className="flex justify-between gap-2 py-2 text-sm"
                  >
                    <span className="truncate">{n.label || n.id}</span>
                    <span className="text-muted-foreground">{n.kind}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      </div>
    </>
  );
}
