import type {
  AttemptState,
  RunEvent,
  RunState,
  RunStatus,
} from "@workflow/fsm";
import type { ApprovalDecision } from "@workflow/types";
import type { Json, Outputs, WorkflowNode } from "./node-context";

export interface RunRecord extends RunState {
  id: string;
  versionId: string;
  input: unknown;
  resumeAt?: Date | null;
  waitNode?: string | null;
  waitingForRunId?: string | null;
  breakpoints?: string[];
  stepPending?: boolean;
  debugPolicy?: {
    field?: string;
    equals?: string;
    onFailure?: boolean;
    failed?: { nodeKey: string; message: string; code?: string };
  } | null;
  output: Record<string, Outputs> | null;
  errorMessage: string | null;
}

export interface AttemptRecord extends AttemptState {
  runId: string;
  versionId: string;
  nodeKey: string;
  attempt: number;
  output: Outputs | null;
  errorMessage: string | null;
}
export interface RunChange {
  runId: string;
  fromStatus: RunStatus;
  toStatus: RunStatus;
  event: RunEvent;
  createdAt: Date;
  metadata: Record<string, unknown>;
}

export interface RunTransaction<R extends RunRecord> {
  run: R;
  waitForApproval?(
    nodeKey: string,
    expiresAt: Date,
    prompt: string,
  ): Promise<{ expiresAt: Date; decision: ApprovalDecision | null }>;
  /** Register under the run lock or recover the original response/deadline. */
  waitForWebhook?(
    nodeKey: string,
    expiresAt: Date,
  ): Promise<{
    expiresAt: Date;
    body: Record<string, Json> | null;
  }>;
  /** Admit once under the parent lock or read the child from a previous delivery. */
  callChild?(
    nodeKey: string,
    versionId: string,
    input: Json,
  ): Promise<
    | { status: "pending"; id: string }
    | { status: "succeeded"; output: Record<string, Outputs> }
    | { status: "failed" }
  >;
  /** Database clock sampled under the run lock. */
  lockedAt?: Date;
  /** Re-check a locked run after external admission I/O, using the database clock. */
  confirmLease?: () => Promise<Date>;
  credentialSubject?: (id: string) => Promise<string | null>;
  resuming?: boolean;
  /** Outputs inherited from a failed run of the same immutable version. */
  retry?: { nodeKey: string; attempts: readonly AttemptRecord[] };
  /** Saved attempts for a due wait or an expired lease, loaded under the run lock. */
  recovery?: {
    attempts: AttemptRecord[];
    exhausted: boolean;
    replayableKinds: ReadonlySet<string>;
  };
  nodes(): Promise<readonly WorkflowNode[]>;
  saveRun(change: RunChange): Promise<void>;
  saveAttempt(attempt: AttemptRecord): Promise<void>;
  activeAttempts(): Promise<AttemptRecord[]>;
}
