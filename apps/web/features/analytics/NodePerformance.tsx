import type { RunAnalytics } from "@workflow/contracts";
import { definitions } from "@workflow/node-definitions";
import { Choice, ChoiceOption } from "@workflow/ui";
import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useContentTransition } from "../../components/shared/useContentTransition";
import { viewUrl } from "../executions/views";
import s from "./analytics.module.css";
import chart from "./performance.module.css";
import {
  elapsed,
  interval,
  type Period,
  percent,
  shortDay,
  timeline,
} from "./report";

function title(kind: string) {
  return Object.hasOwn(definitions, kind)
    ? definitions[kind as keyof typeof definitions].name
    : kind;
}

export function NodePerformance({
  data,
  period,
}: {
  data: RunAnalytics;
  period: Period;
}) {
  const [kind, setKind] = useState("");
  const [rank, sort] = useState("slowest");
  const node = data.nodes.find((n) => n.kind === kind) ?? data.nodes[0];
  const scope = useContentTransition<HTMLDivElement>(node?.kind);
  const ranked = useContentTransition<HTMLDivElement>(rank);
  const range = interval(period.start, period.end);
  if (!node || !range) return null;
  const failed = rank === "failures";
  const rows = failed ? data.failures : data.slowest;
  const link = (attempt?: "failed" | "retry") =>
    viewUrl({ period, filters: { nodeKind: node.kind, attempt } });
  const index = new Map(node.daily.map((d) => [d.day, d]));
  const peak = Math.max(...node.daily.map((d) => d.attempts), 1);
  const days = timeline([], range);
  return (
    <div className={`${s.rankings} ${chart.pair}`}>
      <section className={s.panel} aria-label="Node performance">
        <div className={s.heading}>
          <h2>Node performance</h2>
          <Choice
            aria-label="Node type"
            value={node.kind}
            onValueChange={setKind}
            className="max-w-full w-fit"
          >
            {data.nodes.map((n) => (
              <ChoiceOption key={n.kind} value={n.kind}>
                {title(n.kind)}
              </ChoiceOption>
            ))}
          </Choice>
        </div>
        <div ref={scope}>
          <div className={s.metric} style={{ flexWrap: "wrap" }}>
            <strong>{node.attempts.toLocaleString()}</strong> finished{" "}
            {node.attempts === 1 ? "attempt" : "attempts"}
            <Link prefetch={false} href={link()} className={s.drill}>
              {node.runs} {node.runs === 1 ? "run" : "runs"} ↗
            </Link>
          </div>
          <fieldset
            className={chart.dailyBars}
            aria-label="Finished attempts by UTC queue date"
          >
            {days.map(({ day }) => {
              const row = index.get(day);
              return row ? (
                <Link
                  key={day}
                  prefetch={false}
                  href={viewUrl({
                    period: { start: day, end: day },
                    filters: { nodeKind: node.kind },
                  })}
                  aria-label={`Runs on ${day} with ${row.attempts} {row.attempts === 1 ? "attempt" : "attempts"}, ${row.failed} failures, ${row.retries} retries`}
                  title={`${day} UTC · ${row.attempts} attempts · ${row.failed} failed · ${row.retries} retries · ${elapsed(row.duration)} average`}
                >
                  <span
                    style={{
                      height: `${Math.max(3, (row.attempts / peak) * 100)}%`,
                    }}
                  >
                    <i
                      style={{
                        height: `${(row.failed / row.attempts) * 100}%`,
                      }}
                    />
                  </span>
                </Link>
              ) : (
                <span key={day} title={`${day} · No attempts`} />
              );
            })}
          </fieldset>
          <div className="mt-1 flex justify-between text-xs text-muted-foreground">
            <span>{shortDay(period.start)}</span>
            <span>UTC</span>
            <span>{shortDay(period.end)}</span>
          </div>
          <dl className={chart.latencies}>
            {(["p50", "p95", "p99"] as const).map((key) => (
              <div key={key}>
                <dt>{key.toUpperCase()}</dt>
                <dd>{elapsed(node[key])}</dd>
              </div>
            ))}
          </dl>
          <div className="flex flex-wrap gap-4">
            <Link prefetch={false} className={s.drill} href={link("failed")}>
              <span style={{ color: "var(--failed)" }}>●</span> {node.failed}{" "}
              failed · {percent(node.failed, node.attempts)} ↗
            </Link>
            <Link prefetch={false} className={s.drill} href={link("retry")}>
              {node.retries} retries · {percent(node.retries, node.attempts)} ↗
            </Link>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            Rates use finished attempts. Retries count extra attempts on the
            same node within one run.
          </p>
        </div>
      </section>
      <section className={s.panel} aria-label="Node rankings">
        <div className={s.heading}>
          <h2>Individual nodes</h2>
          <Choice
            aria-label="Rank nodes by"
            className="w-fit"
            value={rank}
            onValueChange={sort}
          >
            <ChoiceOption value="slowest">Slowest P95</ChoiceOption>
            <ChoiceOption value="failures">Most failures</ChoiceOption>
          </Choice>
        </div>
        <div
          className={`mt-2 divide-y ${chart.rankingList}`}
          ref={ranked}
          key={rank}
        >
          {!rows.length && (
            <p className={s.note}>No failed attempts in this period.</p>
          )}
          {rows.map((row) => (
            <Link
              key={JSON.stringify([row.workflowId, row.nodeKey, row.kind])}
              href={viewUrl({
                period,
                filters: {
                  workflowId: row.workflowId,
                  nodeKey: row.nodeKey,
                  nodeKind: row.kind,
                  attempt: failed ? "failed" : undefined,
                },
              })}
              prefetch={false}
              className={chart.nodeDrill}
            >
              <div className="grid min-w-0 gap-0.5">
                <strong className="truncate font-medium">
                  {row.label || row.nodeKey}
                </strong>
                <small className="truncate text-muted-foreground">
                  {row.workflow} · {title(row.kind)}
                </small>
              </div>
              <div className="text-right">
                {failed ? `${row.failed} failed` : elapsed(row.p95)}
                <small className="block text-muted-foreground">
                  {row.attempts} attempts
                </small>
              </div>
              <ArrowUpRight size={14} />
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
