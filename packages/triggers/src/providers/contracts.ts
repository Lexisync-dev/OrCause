import type { TriggerDescriptor } from "@workflow/contracts";
import {
  checkJson,
  isSourceProvider,
  object,
  type SourceProvider,
} from "@workflow/node-definitions";
import type { JsonObject } from "@workflow/types";
import { TriggerError } from "../event";

export interface ProviderEvent {
  id: string;
  type: string;
  body: JsonObject;
}
export interface SignedDelivery {
  raw: Buffer;
  timestamp: string;
  signature: string;
}
export interface PollPage {
  hasMore?: boolean;
  settle?: (committed: boolean) => Promise<void>;
  events: ProviderEvent[];
  cursor: string;
}
export interface PollContext {
  subscriptionId: string;
  /** References from the pinned version. Never pass secret material to adapters. */
  credentialId: string;
  google?: Readonly<Record<string, string>>;
  repository?: string;
  mysql?: Readonly<Record<string, string>>;
  postgres?: Readonly<Record<string, string>>;
  event: string;
  cursor: string | null;
  signal: AbortSignal;
}
// A bounded stream session starts at the last committed checkpoint.
// Never retain a cursor across lease boundaries or acknowledge events here.
export interface StreamContext extends PollContext {
  cursor: string;
  config: Readonly<Record<string, string>>;
}
export class StreamCheckpointError extends Error {
  constructor() {
    super("Stream requires a new checkpoint.");
  }
}
export type TriggerAdapter = TriggerDescriptor &
  (
    | { mode: "stream"; read: (ctx: StreamContext) => Promise<PollPage> }
    | { mode: "webhook"; decode: (raw: Buffer) => ProviderEvent }
    | {
        mode: "poll";
        intervalMs: number;
        poll: (ctx: PollContext) => Promise<PollPage>;
      }
  );

export function validateEvent(value: unknown): ProviderEvent {
  const invalid = new TriggerError(400, "Invalid integration event.");
  if (
    !object(value) ||
    typeof value.id !== "string" ||
    !/^[\w.:-]{1,128}$/.test(value.id) ||
    typeof value.type !== "string" ||
    !/^[\w.:-]{1,80}$/.test(value.type) ||
    !object(value.body)
  )
    throw invalid;
  const event = { id: value.id, type: value.type, body: value.body };
  try {
    checkJson(event);
  } catch {
    throw invalid;
  }
  if (Buffer.byteLength(JSON.stringify(event)) > 64000)
    throw new TriggerError(413, "Integration event too large.");
  return event;
}
export function isDatabaseProvider(
  id: string,
): id is SourceProvider | "mongodb" | "postgres" | "mysql" {
  return (
    isSourceProvider(id) ||
    id === "mongodb" ||
    id === "postgres" ||
    id === "mysql"
  );
}
