import type { ConnectorKind } from "../connectors";
export type PlaygroundKind =
  | "manual"
  | "webhook"
  | "redisTrigger"
  | "rabbitmqTrigger"
  | "kafkaTrigger"
  | "telegramTrigger"
  | "s3Trigger"
  | "mongodbTrigger"
  | "mysqlTrigger"
  | "postgresTrigger"
  | "githubTrigger"
  | "driveTrigger"
  | "gmailTrigger"
  | "sheetsTrigger"
  | "notionTrigger"
  | "slackTrigger"
  | "errorTrigger"
  | "schedule"
  | "set"
  | "code"
  | "math"
  | "splitOut"
  | "filter"
  | "sort"
  | "limit"
  | "removeDuplicates"
  | "groupBy"
  | "flatten"
  | "dateTime"
  | "text"
  | "aggregate"
  | "loopOverItems"
  | "wait"
  | "subWorkflow"
  | "waitForWebhook"
  | "humanApproval"
  | "condition"
  | "switch"
  | "join"
  | "append"
  | "merge"
  | "stopAndError"
  | "respondToWebhook"
  | "output"
  | "github"
  | ConnectorKind
  | "redis"
  | "mongodb"
  | "mysql"
  | "postgres"
  | "googleDrive"
  | "googleSheets"
  | "gmailSend"
  | "slackSend"
  | "httpRequest";

export interface OutputPort {
  id: string;
  label: string;
  color?: string;
}

export interface PlaygroundNode {
  id: string;
  kind: PlaygroundKind;
  config: Record<string, string>;
}
export type WorkflowNode = PlaygroundNode & {
  label: string;
  x: number;
  y: number;
};

export interface HttpTarget {
  url: string;
  method: string;
  credentialId: string;
  kind: "bearer" | "apiKey" | null;
  response: "status" | "json";
  requestsPerMinute?: number;
}
