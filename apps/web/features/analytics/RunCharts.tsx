import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@workflow/ui";
import { ChartColumn, ChartLine, Table2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment } from "react";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import s from "./analytics.module.css";
import {
  type Daily,
  elapsed,
  executionLink,
  outcomes,
  percent,
  shortDay,
} from "./report";

const states = [
  ["succeeded", "Succeeded"],
  ["failed", "Failed"],
  ["active", "Active"],
  ["cancelled", "Cancelled"],
] as const;
const compact = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 1,
});
const axis = {
  axisLine: false,
  tickLine: false,
  tick: { fontSize: 11, fill: "var(--muted-foreground)" },
  tickMargin: 9,
};

function dayLink(
  day: string,
  status?: (typeof states)[number][0] | "finished",
) {
  return executionLink({ start: day, end: day }, { status });
}

function DayDetails({ row, prior }: { row: Daily; prior?: Daily }) {
  return (
    <div className={s.tooltip}>
      <strong>{row.day} · UTC</strong>
      <dl>
        <dt>Runs queued</dt>
        <dd>{row.total.toLocaleString()}</dd>
        {states.map(([key, label]) => (
          <Fragment key={key}>
            <dt>{label}</dt>
            <dd>{row[key].toLocaleString()}</dd>
          </Fragment>
        ))}
        <dt>Avg. queue to finish</dt>
        <dd>
          {row.duration === null ? "—" : `${row.duration.toLocaleString()} ms`}
        </dd>
        {prior && (
          <>
            <dt>{prior.day} · UTC</dt>
            <dd>Previous</dd>
            <dt>Runs queued</dt>
            <dd>{prior.total.toLocaleString()}</dd>
            <dt>Avg. queue to finish</dt>
            <dd>{elapsed(prior.duration)}</dd>
          </>
        )}
      </dl>
    </div>
  );
}
function Activity({
  rows,
  duration = false,
  previous,
}: {
  rows: Daily[];
  duration?: boolean;
  previous?: Daily[];
}) {
  const router = useRouter();
  const points = rows.map((row, index) => ({
    ...row,
    prior: previous?.[index],
    reference: duration
      ? previous?.[index]?.duration
      : previous?.[index]?.total,
  }));
  const hasReference = points.some((point) => point.reference != null);
  const peak = Math.max(...rows.map((d) => d.duration ?? -1));
  if (duration && peak === -1)
    return <p className={s.noTimes}>No completed runs to measure yet.</p>;
  const total = rows.reduce((n, row) => n + row.total, 0);
  return (
    <>
      <div className={s.metric}>
        <strong>{duration ? elapsed(peak) : total.toLocaleString()}</strong>
        <span>
          {duration
            ? "Peak daily average"
            : total === 1
              ? "Run queued"
              : "Runs queued"}
        </span>
        {hasReference ? (
          <span className={s.reference}>Previous period</span>
        ) : (
          previous && <span className="ml-auto">No previous timings</span>
        )}
      </div>
      <div className={s.plot}>
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <ComposedChart
            data={points}
            margin={{ top: 12, right: 16, left: 0, bottom: 5 }}
            accessibilityLayer
            title={
              duration
                ? "Average time from queue to finish per day"
                : "Runs queued per day"
            }
          >
            <CartesianGrid
              vertical={false}
              stroke="var(--border)"
              strokeDasharray="3 4"
            />
            <XAxis
              {...axis}
              dataKey="day"
              tickFormatter={shortDay}
              minTickGap={18}
              interval="preserveStartEnd"
              padding={duration ? { left: 14, right: 14 } : undefined}
            />
            <YAxis
              {...axis}
              width={duration ? 76 : 42}
              allowDecimals={false}
              tickCount={5}
              domain={[
                0,
                duration && peak === 0 && !previous?.some((r) => r.duration)
                  ? 1
                  : "auto",
              ]}
              tickFormatter={(v) => (duration ? elapsed(v) : compact.format(v))}
            />
            <Tooltip
              cursor={
                duration
                  ? { stroke: "var(--input)", strokeDasharray: "4 4" }
                  : { fill: "var(--muted)", radius: 5 }
              }
              isAnimationActive={false}
              filterNull={false}
              content={({ active, label }) => {
                const row = points.find((d) => d.day === label);
                return active && row ? (
                  <DayDetails row={row} prior={row.prior} />
                ) : null;
              }}
            />
            {duration ? (
              <Line
                dataKey="duration"
                name="Average duration"
                stroke="var(--volume)"
                strokeWidth={rows.length > 30 ? 1.6 : 2.5}
                type="linear"
                connectNulls={false}
                dot={({ cx, cy, index }) => {
                  if (cx == null || cy == null) return null;
                  // A day surrounded by missing durations needs its own marker.
                  const isolated =
                    rows[index - 1]?.duration == null &&
                    rows[index + 1]?.duration == null;
                  const dense = rows.length > 30;
                  return (
                    <Link
                      prefetch={false}
                      key={index}
                      href={dayLink(rows[index].day, "finished")}
                      aria-label={`Finished runs on ${rows[index].day}`}
                      className={s.point}
                    >
                      <circle
                        cx={cx}
                        cy={cy}
                        r={dense ? 4 : 9}
                        fill="transparent"
                      />
                      {(!dense || isolated) && (
                        <circle
                          cx={cx}
                          cy={cy}
                          r={3}
                          stroke="var(--volume)"
                          fill="var(--card)"
                          strokeWidth={2}
                        />
                      )}
                    </Link>
                  );
                }}
                activeDot={{ r: 5, pointerEvents: "none" }}
                isAnimationActive={false}
              />
            ) : (
              states.map(([key, label]) => (
                <Bar
                  key={key}
                  dataKey={key}
                  name={label}
                  cursor="pointer"
                  onClick={(_, index) =>
                    router.push(dayLink(rows[index].day, key))
                  }
                  stackId="runs"
                  fill={`var(--${key})`}
                  maxBarSize={52}
                  isAnimationActive={false}
                />
              ))
            )}
            {hasReference && (
              <Line
                dataKey="reference"
                name="Previous period"
                stroke="var(--muted-foreground)"
                strokeWidth={1.6}
                strokeDasharray="4 4"
                isAnimationActive={false}
                activeDot={false}
                pointerEvents="none"
                dot={({ cx, cy, index }) =>
                  cx == null ||
                  cy == null ||
                  points[index - 1]?.reference != null ||
                  points[index + 1]?.reference != null ? null : (
                    <circle
                      key={index}
                      cx={cx}
                      cy={cy}
                      r={3}
                      fill="var(--muted-foreground)"
                      pointerEvents="none"
                    />
                  )
                }
              />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </>
  );
}

function DailyTable({ rows }: { rows: Daily[] }) {
  return (
    <div className={s.daily}>
      <Table aria-label="Daily run data in UTC">
        <TableHeader>
          <TableRow>
            <TableHead>Date · UTC</TableHead>
            <TableHead>Runs</TableHead>
            {states.map(([key, label]) => (
              <TableHead key={key}>{label}</TableHead>
            ))}
            <TableHead>Avg. ms</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.day}>
              <th scope="row">{row.day}</th>
              <TableCell data-label="Runs">
                {row.total ? (
                  <Link
                    prefetch={false}
                    className={s.drill}
                    href={dayLink(row.day)}
                    aria-label={`${row.total} runs on ${row.day}`}
                  >
                    {row.total}
                  </Link>
                ) : (
                  0
                )}
              </TableCell>
              {states.map(([key, label]) => (
                <TableCell key={key} data-label={label}>
                  {row[key] ? (
                    <Link
                      prefetch={false}
                      className={s.drill}
                      href={dayLink(row.day, key)}
                      aria-label={`${row[key]} ${label} on ${row.day}`}
                    >
                      {row[key]}
                    </Link>
                  ) : (
                    0
                  )}
                </TableCell>
              ))}
              <TableCell data-label="Avg. ms">
                {row.duration == null ? (
                  "—"
                ) : (
                  <Link
                    prefetch={false}
                    className={s.drill}
                    aria-label={`Finished runs on ${row.day}, average ${row.duration} ms`}
                    href={dayLink(row.day, "finished")}
                  >
                    {row.duration}
                  </Link>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function Outcomes({ rows }: { rows: Daily[] }) {
  const router = useRouter();
  const period = { start: rows[0].day, end: rows[rows.length - 1].day };
  const totals = outcomes(rows);
  const slices = states.map(([key, name]) => ({
    key,
    name,
    value: totals[key],
    fill: `var(--${key})`,
  }));
  const visible = slices.filter((slice) => slice.value > 0);
  return (
    <section className={s.panel} aria-label="Run outcomes">
      <h2>Run outcomes</h2>
      <div className={s.outcomes}>
        <div className={s.ring}>
          <PieChart
            width={168}
            height={168}
            accessibilityLayer={false}
            aria-hidden="true"
          >
            <Pie
              data={visible}
              cursor="pointer"
              onClick={(_, index) =>
                router.push(
                  executionLink(period, { status: visible[index].key }),
                )
              }
              nameKey="name"
              dataKey="value"
              startAngle={90}
              endAngle={-270}
              innerRadius={61}
              outerRadius={77}
              paddingAngle={visible.length > 1 ? 2 : 0}
              stroke="none"
              isAnimationActive={false}
            />
          </PieChart>
          <div className={s.ringLabel}>
            <strong>{percent(totals.succeeded, totals.total)}</strong>Succeeded
          </div>
        </div>
        <dl className={s.legend}>
          {slices.map(({ key, name, value, fill }) => (
            <div key={key}>
              <dt>
                <span style={{ background: fill }} />
                {value ? (
                  <Link
                    prefetch={false}
                    className={s.outcomeLink}
                    href={executionLink(period, { status: key })}
                    aria-label={`Inspect ${name.toLowerCase()} runs`}
                  >
                    {name}
                  </Link>
                ) : (
                  name
                )}
              </dt>
              <dd>{value.toLocaleString()}</dd>
              <dd>{percent(value, totals.total)}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

export default function RunCharts({
  rows,
  view,
  onView,
  previous,
}: {
  rows: Daily[];
  view: string;
  previous?: Daily[];
  onView: (view: string) => void;
}) {
  return (
    <div className={s.charts}>
      <section className={s.panel} aria-label="Run activity">
        <Tabs animated value={view} onValueChange={onView} className="min-w-0">
          <div className={s.heading}>
            <h2>Run activity</h2>
            <TabsList aria-label="Activity view">
              <TabsTrigger value="runs">
                <ChartColumn />
                Runs
              </TabsTrigger>
              <TabsTrigger value="duration">
                <ChartLine />
                Duration
              </TabsTrigger>
              <TabsTrigger value="table">
                <Table2 />
                Table
              </TabsTrigger>
            </TabsList>
          </div>
          <TabsContent value="runs">
            <Activity rows={rows} previous={previous} />
          </TabsContent>
          <TabsContent value="duration">
            <Activity rows={rows} previous={previous} duration />
          </TabsContent>
          <TabsContent value="table">
            <DailyTable rows={rows} />
          </TabsContent>
        </Tabs>
      </section>
      <Outcomes rows={rows} />
    </div>
  );
}
