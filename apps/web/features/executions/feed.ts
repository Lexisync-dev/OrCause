import {
  type ExecutionTrigger,
  executionTriggers,
  type RunSummary,
} from "@workflow/contracts";

export function dateRange(day: string) {
  if (!day) return {};
  const start = new Date(`${day}T00:00:00`);
  if (!Number.isFinite(start.getTime())) return {};
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  return { from: start.toISOString(), until: end.toISOString() };
}

export function statistics(rows: RunSummary[]) {
  const durations = rows.flatMap((row) =>
    row.finishedAt
      ? [Date.parse(row.finishedAt) - Date.parse(row.queuedAt)]
      : [],
  );
  return {
    failed: rows.filter((r) => r.status === "failed").length,
    average: durations.length
      ? Math.round(durations.reduce((sum, d) => sum + d, 0) / durations.length)
      : null,
  };
}

export const triggerNames: Record<ExecutionTrigger, string> = {
  manual: "Manual",
  webhook: "Webhook",
  schedule: "Schedule",
  errorTrigger: "Error",
};

export const statuses = [
  "active",
  "finished",
  "queued",
  "running",
  "waiting",
  "succeeded",
  "failed",
  "cancelled",
] as const;
export function linkedFilters(params: import("../analytics/report").Params) {
  const workflowId =
    typeof params.workflowId === "string" &&
    /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(params.workflowId)
      ? params.workflowId
      : undefined;
  return {
    workflowId,
    trigger: executionTriggers.find((key) => key === params.trigger),
    status: statuses.find((key) => key === params.status),
  };
}
