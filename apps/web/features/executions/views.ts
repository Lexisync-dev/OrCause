import type { ExecutionFilters, WorkspaceRun } from "@workflow/contracts";
import {
  interval,
  type Params,
  type Period,
  readPeriod,
} from "../analytics/report";
import { linkedFilters } from "./feed";

export type RunRef = Pick<WorkspaceRun, "workflowId" | "id">;
export type View = {
  filters: ExecutionFilters;
  period?: Period;
  day?: string;
  days?: number;
  run?: RunRef;
};
export function readView(params: Params): View {
  const period = readPeriod(params);
  const day =
    !period &&
    typeof params.day === "string" &&
    interval(params.day, params.day)
      ? params.day
      : undefined;
  const id = (v: Params[string]) =>
    typeof v === "string" &&
    /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(v);
  const run =
    typeof params.run === "string" &&
    typeof params.owner === "string" &&
    id(params.run) &&
    id(params.owner)
      ? { workflowId: params.owner, id: params.run }
      : undefined;
  const days =
    typeof params.days === "string" &&
    ["0", "7", "30", "90"].includes(params.days)
      ? Number(params.days)
      : undefined;
  return { filters: linkedFilters(params), period, day, days, run };
}
export function viewUrl({ filters, period, day, days, run }: View) {
  const p = new URLSearchParams();
  for (const [key, value] of Object.entries({
    ...filters,
    ...period,
    day,
    days: period || day ? undefined : days,
    run: run?.id,
    owner: run?.workflowId,
  }))
    if (value !== undefined && value !== "") p.set(key, String(value));
  return `/executions${p.size ? `?${p}` : ""}`;
}
export const optionalColumns = ["Trigger", "Queued", "Duration"] as const;
export type Column = (typeof optionalColumns)[number];
export type Preset = { name: string; url: string; hidden: Column[] };
export function preferences(raw: string) {
  const p = JSON.parse(raw);
  const cols = (v: unknown) =>
    optionalColumns.filter((c) => Array.isArray(v) && v.includes(c));
  const presets: Preset[] = [];
  if (Array.isArray(p?.presets))
    for (const item of p.presets) {
      if (
        typeof item?.name !== "string" ||
        typeof item.url !== "string" ||
        !item.url.startsWith("/executions?")
      )
        continue;
      const parsed = readView(
        Object.fromEntries(new URLSearchParams(item.url.split("?")[1])),
      );
      presets.push({
        name: item.name.slice(0, 48),
        url: viewUrl({ ...parsed, run: undefined }),
        hidden: cols(item.hidden),
      });
    }
  return { hidden: cols(p?.hidden), presets };
}
