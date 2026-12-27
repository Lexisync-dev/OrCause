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
import { type Daily, elapsed, outcomes, percent, shortDay } from "./report";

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

function DayDetails({ row }: { row: Daily }) {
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
      </dl>
    </div>
  );
}
function Activity({
  rows,
  duration = false,
}: {
  rows: Daily[];
  duration?: boolean;
}) {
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
      </div>
      <div className={s.plot}>
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <ComposedChart
            data={rows}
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
              domain={[0, duration && peak === 0 ? 1 : "auto"]}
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
                const row = rows.find((d) => d.day === label);
                return active && row ? <DayDetails row={row} /> : null;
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
                  if (rows.length > 30 && !isolated) return null;
                  return (
                    <circle
                      key={index}
                      cx={cx}
                      cy={cy}
                      r={3}
                      stroke="var(--volume)"
                      fill="var(--card)"
                      strokeWidth={2}
                    />
                  );
                }}
                activeDot={{ r: 5 }}
                isAnimationActive={false}
              />
            ) : (
              states.map(([key, label]) => (
                <Bar
                  key={key}
                  dataKey={key}
                  name={label}
                  stackId="runs"
                  fill={`var(--${key})`}
                  maxBarSize={52}
                  isAnimationActive={false}
                />
              ))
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
              <TableCell data-label="Runs">{row.total}</TableCell>
              {states.map(([key, label]) => (
                <TableCell key={key} data-label={label}>
                  {row[key]}
                </TableCell>
              ))}
              <TableCell data-label="Avg. ms">{row.duration ?? "—"}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function Outcomes({ rows }: { rows: Daily[] }) {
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
                {name}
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
}: {
  rows: Daily[];
  view: string;
  onView: (view: string) => void;
}) {
  return (
    <div className={s.charts}>
      <section className={s.panel} aria-label="Run activity">
        <Tabs value={view} onValueChange={onView} className="min-w-0">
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
            <Activity rows={rows} />
          </TabsContent>
          <TabsContent value="duration">
            <Activity rows={rows} duration />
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
