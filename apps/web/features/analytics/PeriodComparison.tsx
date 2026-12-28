import type { RunAnalytics } from "@workflow/contracts";
import Link from "next/link";
import { useContentTransition } from "../../components/shared/useContentTransition";
import s from "./analytics.module.css";
import {
  change,
  executionLink,
  outcomes,
  type Period,
  percent,
  rangeText,
  successDelta,
} from "./report";

export function PeriodComparison({
  days,
  prior,
  previous,
}: {
  days: RunAnalytics["days"];
  prior: RunAnalytics["days"];
  previous: Period;
}) {
  const panel = useContentTransition<HTMLElement>(
    previous.start + previous.end,
    true,
  );
  const current = outcomes(days);
  const baseline = outcomes(prior);
  const measures = [
    [
      "Runs",
      current.total.toLocaleString(),
      baseline.total.toLocaleString(),
      change(current.total, baseline.total),
    ],
    [
      "Success rate",
      percent(current.succeeded, current.total),
      percent(baseline.succeeded, baseline.total),
      successDelta(current, baseline),
    ],
    [
      "Failed",
      current.failed.toLocaleString(),
      baseline.failed.toLocaleString(),
      change(current.failed, baseline.failed),
    ],
  ];
  return (
    <section
      ref={panel}
      className={s.comparison}
      aria-label="Period comparison"
    >
      <div>
        <span>Previous period</span>
        <Link href={executionLink(previous)}>{rangeText(previous)} UTC</Link>
      </div>
      {measures.map(([label, value, before, delta]) => (
        <div key={label}>
          <span>
            {label}
            {before === "—" ? null : ` · was ${before}`}
          </span>
          <div>
            <strong>{value}</strong>{" "}
            <span
              title={
                label === "Success rate"
                  ? "Change in percentage points"
                  : "Change from previous period"
              }
            >
              {delta}
            </span>
          </div>
        </div>
      ))}
    </section>
  );
}
