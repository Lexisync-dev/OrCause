import type { RunAnalytics } from "@workflow/contracts";
import { definitions } from "@workflow/node-definitions";
import { motionPresets } from "@workflow/ui";
import { ArrowUpRight, Box } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { Glyph } from "../workflow-builder/nodes/NodeGlyph";
import s from "./analytics.module.css";
import { change, elapsed, executionLink, type Period } from "./report";

function RankingBar({ ratio }: { ratio: number }) {
  return (
    <div className={s.track}>
      <motion.span
        className="origin-left"
        initial={false}
        animate={{ scaleX: ratio }}
        transition={motionPresets.layout}
      />
    </div>
  );
}

function NodeName({ kind }: { kind: string }) {
  if (!Object.hasOwn(definitions, kind))
    return (
      <>
        <Box />
        {kind}
      </>
    );
  const key = kind as keyof typeof definitions;
  return (
    <>
      <Glyph kind={key} />
      {definitions[key].name}
    </>
  );
}

export function Rankings({
  workflows,
  nodes,
  period,
  previous,
}: Pick<RunAnalytics, "workflows" | "nodes"> & {
  period: Period;
  previous?: RunAnalytics["nodes"];
}) {
  const most = Math.max(1, ...workflows.map((w) => w.total));
  const slowest = Math.max(1, ...nodes.map((n) => n.duration));
  return (
    <div className={`${s.rankings} ${s.tables}`}>
      <section className={s.panel}>
        <h2>Most executed workflows</h2>
        {!workflows.length ? (
          <p className={s.note}>No workflow activity.</p>
        ) : (
          <div className={s.tableScroll}>
            <table className={s.ranking} aria-label="Most executed workflows">
              <thead>
                <tr>
                  <th>Workflow</th>
                  <th>Runs</th>
                  <th>Failed</th>
                </tr>
              </thead>
              <tbody>
                {workflows.map((w) => (
                  <tr key={w.id}>
                    <th scope="row">
                      <Link
                        className={s.name}
                        href={`/builder?workflow=${w.id}`}
                        title={w.name}
                      >
                        <span>{w.name}</span>
                        <ArrowUpRight />
                      </Link>
                      <RankingBar ratio={w.total / most} />
                    </th>
                    <td>
                      <Link
                        prefetch={false}
                        className={s.drill}
                        aria-label={`View ${w.total} runs of ${w.name}`}
                        href={executionLink(period, { workflowId: w.id })}
                      >
                        {w.total.toLocaleString()}
                      </Link>
                    </td>
                    <td data-failed={w.failed > 0}>
                      {w.failed ? (
                        <Link
                          prefetch={false}
                          className={s.drill}
                          aria-label={`View ${w.failed} failed runs of ${w.name}`}
                          href={executionLink(period, {
                            workflowId: w.id,
                            status: "failed",
                          })}
                        >
                          {w.failed.toLocaleString()}
                        </Link>
                      ) : (
                        0
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <section className={s.panel}>
        <h2>Slowest node types</h2>
        {!nodes.length ? (
          <p className={s.note}>No finished node attempts in this range.</p>
        ) : (
          <div className={s.tableScroll}>
            <table className={s.ranking} aria-label="Slowest node types">
              <thead>
                <tr>
                  <th>Node</th>
                  <th>Avg. time</th>
                  <th>Attempts</th>
                  <th>Failed</th>
                </tr>
              </thead>
              <tbody>
                {nodes.map((n) => {
                  const before = previous?.find((p) => p.kind === n.kind);
                  return (
                    <tr key={n.kind}>
                      <th scope="row">
                        <div className={s.name} title={n.kind}>
                          <NodeName kind={n.kind} />
                        </div>
                        <RankingBar ratio={n.duration / slowest} />
                      </th>
                      <td title={`${n.duration.toLocaleString()} ms`}>
                        {elapsed(n.duration)}
                        {previous && (
                          <small
                            className={s.trend}
                            data-direction={
                              before && before.duration !== n.duration
                                ? before.duration > n.duration
                                  ? "faster"
                                  : "slower"
                                : undefined
                            }
                            title={
                              before
                                ? `Previous average ${elapsed(before.duration)} · ${before.attempts} attempts`
                                : "No previous sample"
                            }
                          >
                            {before ? change(n.duration, before.duration) : "—"}
                          </small>
                        )}
                      </td>
                      <td>{n.attempts.toLocaleString()}</td>
                      <td data-failed={n.failed > 0}>
                        {n.failed.toLocaleString()}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
