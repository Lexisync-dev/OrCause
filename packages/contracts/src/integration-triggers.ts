import { z } from "zod";
export const ProviderSelectionSchema = z.strictObject({
  provider: z.string().regex(/^[a-z][a-z0-9-]{0,47}$/),
  event: z.string().regex(/^[a-zA-Z0-9_.:-]{1,80}$/),
});
export type ProviderSelection = z.infer<typeof ProviderSelectionSchema>;
export interface TriggerDescriptor {
  id: string;
  label: string;
  mode: "webhook" | "poll" | "stream";
  events: readonly string[];
}
export interface SubscriptionStatus extends ProviderSelection {
  mode: TriggerDescriptor["mode"];
  nextAt: string | null;
  lastCheckedAt: string | null;
  lastReceivedAt: string | null;
  failures: number;
}
