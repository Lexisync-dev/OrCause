import type { JsonObject } from "@workflow/contracts";
export class SourceLost extends Error {}
export interface SourceQuery {
  config: Readonly<Record<string, string>>;
  subscriptionId: string;
  cursor: string | null;
  signal: AbortSignal;
}
export interface SourceBatch {
  cursor: string;
  events: { id: string; type: string; body: JsonObject }[];
  hasMore?: boolean;
  settle?: (committed: boolean) => Promise<void>;
}
