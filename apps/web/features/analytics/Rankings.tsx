import type { RunAnalytics } from "@workflow/contracts";
import { definitions } from "@workflow/node-definitions";
import { ArrowUpRight, Box } from "lucide-react";
import Link from "next/link";
import { Glyph } from "../workflow-builder/nodes/NodeGlyph";
import s from "./analytics.module.css";
import { elapsed } from "./report";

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
}: Pick<RunAnalytics, "workflows" | "nodes">) {
  const most = Math.max(1, ...workflows.map((w) => w.total));
  const slowest = Math.max(1, ...nodes.map((n) => n.duration));
  return (
    <div className={s.rankings}>
      <section className={s.panel}>
        <h2>Most executed workflows</h2>
        {!workflows.length ? (
          <p className={s.note}>No workflow activity.</p>
        ) : (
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
                    <div className={s.track}>
                      <span style={{ width: `${(100 * w.total) / most}%` }} />
                    </div>
                  </th>
                  <td>{w.total.toLocaleString()}</td>
                  <td data-failed={w.failed > 0}>
                    {w.failed.toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      <section className={s.panel}>
        <h2>Slowest node types</h2>
        {!nodes.length ? (
          <p className={s.note}>No finished node attempts in this range.</p>
        ) : (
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
              {nodes.map((n) => (
                <tr key={n.kind}>
                  <th scope="row">
                    <div className={s.name} title={n.kind}>
                      <NodeName kind={n.kind} />
                    </div>
                    <div className={s.track}>
                      <span
                        style={{ width: `${(100 * n.duration) / slowest}%` }}
                      />
                    </div>
                  </th>
                  <td title={`${n.duration.toLocaleString()} ms`}>
                    {elapsed(n.duration)}
                  </td>
                  <td>{n.attempts.toLocaleString()}</td>
                  <td data-failed={n.failed > 0}>
                    {n.failed.toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
