import type { Json } from "@workflow/types";
import { z } from "zod";
import {
  ProviderSelectionSchema,
  type SubscriptionStatus,
  type TriggerDescriptor,
} from "./integration-triggers";
export const WebhookActionSchema = z.strictObject({
  action: z.enum(["activate", "deactivate", "listen", "stop"]),
  integration: ProviderSelectionSchema.optional(),
  source: z.enum(["redis", "telegram", "s3", "kafka", "rabbitmq"]).optional(),
  mongodb: z.literal(true).optional(),
  mysql: z.literal(true).optional(),
  postgres: z.literal(true).optional(),
  github: z.literal(true).optional(),
  google: z.enum(["drive", "gmail", "sheets"]).optional(),
  notion: z.literal(true).optional(),
  slack: z.literal(true).optional(),
  revision: z.int().positive(),
  activeVersionId: z.uuid().nullable(),
});
export type WebhookAction = z.infer<typeof WebhookActionSchema>;
export interface WebhookStatus {
  github?: {
    repository: string;
    event: string;
    state: "registering" | "active" | "retrying";
    checkedAt: string | null;
    nextAt: string;
    failures: number;
  };
  githubCleanup?: number;
  githubReady?: boolean;
  notionEventsUrl?: string | null;
  notionBound?: boolean;
  slackEventsUrl?: string | null;
  slackBound?: boolean;
  integrations?: TriggerDescriptor[];
  subscription?: SubscriptionStatus;
  liveUrl: string | null;
  activeVersionId: string | null;
  activeVersionNo: number | null;
  testUrl: string | null;
  expiresAt: string | null;
  sample: Json | null;
}
