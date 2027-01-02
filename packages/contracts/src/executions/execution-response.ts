import type {
  ApprovalDecision,
  AttemptStatus,
  Json,
  JsonObject,
  Outputs,
  PlaygroundKind,
  RunStatus,
} from "@workflow/types";
import type { CursorPage } from "../common/pagination";
export interface ApprovalReview {
  id: string;
  prompt: string;
  expiresAt: string;
  outcome: ApprovalDecision | null;
}
export interface RateLimitWait {
  provider: "google" | "github" | "slack" | "http";
  scope: "provider" | "account" | "operation" | "resource" | "unavailable";
  retryAfterMs: number;
}
export type ExecutionWait = { nodeKey: string } & (
  | {
      childRunId?: never;
      rateLimit?: RateLimitWait;
      breakpoint?: boolean;
      failure?: boolean;
      resumeAt: string;
      approval?: ApprovalReview;
      callback?: { url: string; expiresAt: string; receivedAt: string | null };
    }
  | {
      childRunId: string;
      rateLimit?: never;
      approval?: never;
      callback?: never;
      resumeAt?: never;
      breakpoint?: never;
      failure?: never;
    }
);

export interface RunLineage {
  parent?: { runId: string; versionId: string; nodeKey: string };
  wait?: ExecutionWait;
}

export interface PlaygroundResult extends RunLineage {
  executionId?: string;
  status: RunStatus;
  durationMs: number;
  events: RunStatus[];
  attempts: {
    nodeKey: string;
    durationMs?: number;
    handled?: boolean;
    status: AttemptStatus;
    output: Outputs | null;
  }[];
  output: Record<string, Outputs> | null;
  errorMessage: string | null;
}

export interface RunSummary extends RunLineage {
  errorOf?: string;
  rerunOf: string | null;
  retryOf: string | null;
  retryNode: string | null;
  id: string;
  versionNo: number;
  status: RunStatus;
  queuedAt: string;
  startedAt: string | null;
  finishedAt: string | null;
}
export interface RunPage extends CursorPage {
  runs: RunSummary[];
}
export interface NodeHistory {
  approval?: ApprovalReview;
  child?: {
    runId: string;
    workflowId: string;
    versionId: string;
    status: RunStatus;
  };
  reusedFrom: string | null;
  id: string;
  label: string;
  kind: PlaygroundKind;
  itemCounts?: { matched: number; excluded: number };
  joinCounts?: { pairs: number; unmatchedLeft: number; unmatchedRight: number };
  appendCounts?: { collections: number; items: number };
  summaryCounts?: { input: number; output: number };
  loopProgress?: {
    completed: number;
    total: number;
    processed: number;
    items: number;
  };
  matchedPorts?: { id: string; label: string }[];
  inputs: {
    source: string | null;
    sourcePort: string;
    targetPort?: string;
    value: Json;
  }[];
  attempts: {
    attempt: number;
    status: AttemptStatus;
    startedAt: string;
    finishedAt: string | null;
    output: Outputs | null;
    errorMessage: string | null;
  }[];
}
export interface RunDetail extends RunSummary {
  versionId?: string;
  input: JsonObject;
  failedNode: string | null;
  errorMessage: string | null;
  nodes: NodeHistory[];
}

export const executionSorts = [
  "queued",
  "duration",
  "workflow",
  "status",
] as const;
export const executionTriggers = [
  "manual",
  "schedule",
  "webhook",
  "errorTrigger",
  "driveTrigger",
  "gmailTrigger",
  "sheetsTrigger",
  "notionTrigger",
  "slackTrigger",
  "redisTrigger",
  "rabbitmqTrigger",
  "kafkaTrigger",
  "telegramTrigger",
  "s3Trigger",
  "mongodbTrigger",
  "mysqlTrigger",
  "postgresTrigger",
  "githubTrigger",
] as const;
export type ExecutionTrigger = (typeof executionTriggers)[number];
export type ExecutionSort = (typeof executionSorts)[number];
export interface ExecutionFilters {
  search?: string;
  nodeKind?: string;
  nodeKey?: string;
  attempt?: "failed" | "retry";
  workflowId?: string;
  status?: RunStatus | "active" | "finished";
  trigger?: ExecutionTrigger;
  sort?: ExecutionSort;
  direction?: "asc" | "desc";
  from?: string;
  until?: string;
  before?: string;
}
export interface WorkspaceRun extends RunSummary {
  trigger: ExecutionTrigger | null;
  workflowId: string;
  workflowName: string;
  versionId: string;
}
export interface WorkspaceRunPage extends CursorPage {
  runs: WorkspaceRun[];
}
export interface Delivery {
  id: string;
  kind: "Webhook" | "Schedule" | "Error" | "Integration";
  status: RunStatus;
  queuedAt: string;
  version: number;
}
export interface RunAnalytics {
  days: {
    day: string;
    total: number;
    succeeded: number;
    failed: number;
    cancelled: number;
    duration: number | null;
  }[];
  workflows: { name: string; id: string; total: number; failed: number }[];
  nodes: NodeMetrics[];
  slowest: RankedNode[];
  failures: RankedNode[];
}
export interface RankedNode {
  workflowId: string;
  workflow: string;
  nodeKey: string;
  label: string;
  kind: string;
  attempts: number;
  failed: number;
  runs: number;
  duration: number;
  p95: number;
}
export interface NodeMetrics {
  kind: string;
  duration: number;
  attempts: number;
  failed: number;
  retries: number;
  runs: number;
  p50: number;
  p95: number;
  p99: number;
  daily: {
    day: string;
    attempts: number;
    failed: number;
    retries: number;
    duration: number;
  }[];
}
