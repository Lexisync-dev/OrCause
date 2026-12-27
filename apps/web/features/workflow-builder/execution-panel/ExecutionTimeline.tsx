import type { PlaygroundResult } from "@workflow/contracts";
import { Button, motionTiming, StatusBadge } from "@workflow/ui";
import { Pause, Play, RotateCcw } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { isActiveStatus } from "../../../lib/executions/run-state";
import { useBuilderStore } from "../stores/useBuilderStore";
import s from "./execution.module.css";
import { longestStep, type Replay } from "./replay";

export function ExecutionTimeline({
  result,
  onFrame,
  connected,
}: {
  result: PlaygroundResult;
  onFrame: (frame?: Replay) => void;
  connected: boolean;
}) {
  const { attempts } = result;
  const live = isActiveStatus(result.status);
  const nodes = useBuilderStore((state) => state.nodes);
  const [index, seek] = useState<number>();
  const [playing, play] = useState(false);
  const reduced = useReducedMotion();
  const longest = longestStep(attempts);
  const max = attempts[longest]?.durationMs || 1;
  const current = index ?? attempts.length - 1;
  useEffect(() => {
    if (!live && index !== undefined && connected) onFrame({ result, index });
    else onFrame();
    return () => onFrame();
  }, [result, index, live, onFrame, connected]);
  useEffect(() => {
    if (!playing || live) return;
    const timer = setTimeout(() => {
      if (current >= attempts.length - 1) play(false);
      else seek(current + 1);
    }, 800);
    return () => clearTimeout(timer);
  }, [playing, current, live, attempts.length]);
  if (!attempts.length)
    return <p className={s.muted}>Waiting for the first step…</p>;
  return (
    <section aria-label="Execution timeline" className={s.timeline}>
      <div className={s.bar}>
        {live ? (
          <StatusBadge variant="inline" status={result.status} />
        ) : (
          <>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                if (!playing && current === attempts.length - 1) seek(0);
                play(!playing);
              }}
            >
              {playing ? <Pause /> : <Play />}
              {playing ? "Pause" : "Replay"}
            </Button>
            <input
              type="range"
              aria-label="Replay step"
              min={1}
              max={attempts.length}
              value={current + 1}
              onChange={(e) => {
                play(false);
                seek(e.target.valueAsNumber - 1);
              }}
            />
            <span>
              {current + 1} / {attempts.length}
            </span>
            {index !== undefined && (
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label="Exit replay"
                title="Exit replay"
                onClick={() => {
                  play(false);
                  seek(undefined);
                }}
              >
                <RotateCcw />
              </Button>
            )}
          </>
        )}
        {!connected && <small>Recorded steps only · draft changed</small>}
      </div>
      {attempts.map((step, i) => {
        const label =
          nodes.find((n) => n.id === step.nodeKey)?.data.label || step.nodeKey;
        const duration = step.durationMs;
        return (
          <button
            type="button"
            key={JSON.stringify([step.nodeKey, i])}
            disabled={live}
            aria-current={current === i ? "step" : undefined}
            onClick={() => {
              play(false);
              seek(i);
            }}
            className={s.segment}
            data-slowest={i === longest}
            data-future={i > current}
          >
            <span className={s.segmentLabel} title={label}>
              {label}
            </span>
            <span className={s.track}>
              <motion.span
                className={s.fill}
                initial={false}
                animate={{
                  scaleX:
                    duration === undefined
                      ? 0
                      : Math.max(0.012, duration / max),
                }}
                transition={{ duration: reduced ? 0 : motionTiming.enter }}
              />
            </span>
            <span>{duration === undefined ? "—" : `${duration} ms`}</span>
            <StatusBadge
              variant="inline"
              status={step.handled ? "handled" : step.status}
            />
            {i === longest && <small>Longest</small>}
          </button>
        );
      })}
    </section>
  );
}
