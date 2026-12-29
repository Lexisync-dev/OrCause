import type { ApprovalDecision, Json, Outputs } from "@workflow/types";

export type { Json, Outputs } from "@workflow/types";
export interface NodeContext {
  /** Null is a confirmed timeout. Undefined means there was no checkpoint. */
  approval?: ApprovalDecision | null;
  /** A received JSON object, or null when the callback expired. */
  callback?: { body: Record<string, Json> | null };
  /** Result of a committed child run, available only to the calling node. */
  childOutput?: Record<string, Outputs>;
  /** A private copy of a completed ancestor’s port outputs. */
  getNodeOutput?: (id: string) => Outputs | undefined;
  signal?: AbortSignal;
  runId: string;
  attempt: number;
  nodeKey: string;
  config: Record<string, unknown>;
  input: Json;
  inputs: { port: string; source: string; value: Json }[];
}
export type NodeExecutor = (context: NodeContext) => Outputs | Promise<Outputs>;
export type Executors = Readonly<Record<string, NodeExecutor>>;

export interface WorkflowNode {
  nodeKey: string;
  kind: string;
  config: Record<string, unknown>;
  outgoing: readonly {
    targetKey: string;
    sourcePort: string;
    targetPort: string;
  }[];
}
