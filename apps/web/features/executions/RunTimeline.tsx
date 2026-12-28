import type { RunDetail } from "@workflow/contracts";
import { motionPresets, StatusBadge } from "@workflow/ui";
import { motion } from "motion/react";
import { elapsed } from "../analytics/report";
import { Glyph } from "../workflow-builder/nodes/NodeGlyph";
import s from "./center.module.css";
import { timeline } from "./run-timeline";

export function RunTimeline({ run, now }: { run: RunDetail; now: number }) {
  const start = Date.parse(run.queuedAt);
  const end = run.finishedAt ? Date.parse(run.finishedAt) : now;
  const total = Math.max(0, end - start);
  const steps = timeline(run);
  const idle = run.nodes.filter((node) => !node.attempts.length);
  const percent = (value: number) =>
    Math.min(100, (100 * Math.max(0, value)) / Math.max(total, 1));
  return (
    <section aria-label="Node timeline" className={s.timeline}>
      <div className="flex justify-between gap-2 text-muted-foreground">
        <span>{steps.length} attempts</span>
        <span>{elapsed(total)} since queue</span>
      </div>
      {steps.map(({ node, attempt }) => {
        const offset = Date.parse(attempt.startedAt) - start;
        const duration = Math.max(
          0,
          (attempt.finishedAt ? Date.parse(attempt.finishedAt) : end) -
            start -
            offset,
        );
        return (
          <div
            key={JSON.stringify([node.id, attempt.attempt])}
            className={s.step}
          >
            <div className="flex items-center gap-2">
              <Glyph kind={node.kind} />
              <strong title={node.label} className="truncate">
                {node.label}
              </strong>
              <span className="text-muted-foreground">#{attempt.attempt}</span>
              <span className="ml-auto">
                <StatusBadge status={attempt.status} variant="inline" />
              </span>
            </div>
            {node.reusedFrom ? (
              <span className="text-muted-foreground">
                Reused from {node.reusedFrom.slice(0, 8)}
              </span>
            ) : (
              <>
                <div className={s.track} aria-hidden>
                  <motion.span
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    transition={motionPresets.enter}
                    data-status={attempt.status}
                    style={{
                      left: `min(calc(100% - 3px), ${percent(offset)}%)`,
                      width: `${percent(duration)}%`,
                    }}
                  />
                </div>
                <div className="flex justify-between text-muted-foreground">
                  <time
                    dateTime={attempt.startedAt}
                    title={new Date(attempt.startedAt).toLocaleString()}
                  >
                    +{elapsed(Math.max(0, offset))}
                  </time>
                  <span>{elapsed(duration)}</span>
                </div>
              </>
            )}
            {attempt.errorMessage && (
              <p className="break-words text-destructive">
                {attempt.errorMessage}
              </p>
            )}
          </div>
        );
      })}
      {idle.map((node) => (
        <div
          key={node.id}
          className="flex items-center gap-2 border-t py-3 text-muted-foreground"
        >
          <Glyph kind={node.kind} />
          <span className="truncate">{node.label}</span>
          <span className="ml-auto shrink-0">
            {node.reusedFrom
              ? "Reused"
              : run.wait?.nodeKey === node.id
                ? "Waiting"
                : run.finishedAt
                  ? "Skipped"
                  : "Pending"}
          </span>
        </div>
      ))}
    </section>
  );
}
