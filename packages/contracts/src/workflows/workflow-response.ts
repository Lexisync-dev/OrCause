export type { WorkflowOrganization } from "@workflow/types";

import type {
  CanvasAnnotation,
  RunId,
  WorkflowDefinition,
  WorkflowIdentity,
  WorkflowOrganization,
  WorkflowVersion,
} from "@workflow/types";
export interface PlaygroundDraft extends WorkflowDefinition {
  name: string;
  annotations?: CanvasAnnotation[];
}
export type PlaygroundVersion = WorkflowVersion;
export interface SubWorkflowVersion {
  workflowId: string;
  name: string;
  versionId: string;
  versionNo: number;
}
export interface PlaygroundEntry extends WorkflowIdentity {
  organization: WorkflowOrganization | null;
  updatedAt: string;
  revision: number;
  versionNo: number;
  published: boolean;
  activeVersionNo: number | null;
  trigger:
    | "manual"
    | "webhook"
    | "schedule"
    | "errorTrigger"
    | "driveTrigger"
    | "gmailTrigger"
    | "sheetsTrigger"
    | "notionTrigger"
    | "slackTrigger"
    | "redisTrigger"
    | "rabbitmqTrigger"
    | "kafkaTrigger"
    | "telegramTrigger"
    | "s3Trigger"
    | "mongodbTrigger"
    | "mysqlTrigger"
    | "postgresTrigger"
    | "githubTrigger"
    | null;
}
export interface SavedPlayground extends PlaygroundVersion, PlaygroundDraft {
  runId: RunId | null;
}

export interface WorkflowHistory {
  current: PlaygroundVersion;
  versions: {
    id: string;
    versionNo: number;
    createdAt: string;
    publishedAt: string | null;
  }[];
}

export interface TemplateEntry {
  id: string;
  name: string;
  category: string;
  nodes: number;
  credentials: number;
  kinds: string[];
}
export function portable({ name, nodes, edges, annotations }: PlaygroundDraft) {
  return {
    format: "workflow/v1",
    draft: {
      name,
      edges,
      annotations,
      nodes: nodes.map((n) => {
        const config = { ...n.config };
        if (config.credentialId) config.credentialId = "@choose";
        if (config.sourceWorkflowId) config.sourceWorkflowId = "";
        if (n.kind === "subWorkflow") config.versionId = "";
        return { ...n, config };
      }),
    },
  };
}

export interface Dependency {
  label: string;
  latest: boolean;
  workflowId: string;
  workflow: string;
  version: number;
  active: boolean;
  node: string;
  kind: string;
  credentialId: string | null;
  credential: string | null;
  sourceId: string | null;
  source: string | null;
  broken: boolean;
}

export interface WorkflowThumbnail {
  id: string;
  revision: number;
  nodes: Pick<PlaygroundDraft["nodes"][number], "id" | "x" | "y" | "kind">[];
  edges: PlaygroundDraft["edges"];
}
