import {
  type ExecutionTrigger,
  executionSorts,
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
  driveTrigger: "Google Drive",
  gmailTrigger: "Gmail",
  sheetsTrigger: "Google Sheets",
  notionTrigger: "Notion",
  slackTrigger: "Slack",
  rabbitmqTrigger: "RabbitMQ",
  kafkaTrigger: "Kafka",
  telegramTrigger: "Telegram",
  s3Trigger: "Amazon S3",
  redisTrigger: "Redis",
  mongodbTrigger: "MongoDB",
  mysqlTrigger: "MySQL",
  postgresTrigger: "PostgreSQL",
  githubTrigger: "GitHub",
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
    ...(typeof params.search === "string" && params.search.trim()
      ? { search: params.search.trim().slice(0, 100) }
      : {}),
    ...(executionSorts.includes(params.sort as (typeof executionSorts)[number])
      ? { sort: executionSorts.find((k) => k === params.sort) }
      : {}),
    ...(params.direction === "asc" || params.direction === "desc"
      ? { direction: params.direction as "asc" | "desc" }
      : {}),
    workflowId,
    nodeKind:
      typeof params.nodeKind === "string" && params.nodeKind.length <= 100
        ? params.nodeKind
        : undefined,
    nodeKey:
      typeof params.nodeKey === "string" && params.nodeKey.length <= 256
        ? params.nodeKey
        : undefined,
    attempt: (["failed", "retry"] as const).find((k) => k === params.attempt),
    trigger: executionTriggers.find((key) => key === params.trigger),
    status: statuses.find((key) => key === params.status),
  };
}
