import {
  googleScopes,
  googleServices,
  supportsOAuthAction,
} from "@workflow/types";

export { googleScopes, googleServices } from "@workflow/types";

import {
  type ConnectorKind,
  connectorKinds,
  oauthProviderIds,
} from "@workflow/types";

export {
  type ConnectorKind,
  connectorKinds,
  isConnector,
} from "@workflow/types";

import type { OAuthMetadata } from "@workflow/types";
import { z } from "zod";

export const CredentialKindSchema = z.enum([
  "apiKey",
  "bearer",
  "webhook",
  "slackBot",
  "githubPat",
  ...connectorKinds,
  "redis",
  "mongodb",
  "mysql",
  "postgres",
  "microsoftOAuth",
  "googleOAuth",
]);
export type CredentialKind = z.infer<typeof CredentialKindSchema>;
export const CredentialIdSchema = z.uuid();
export const CredentialReferenceSchema = z.strictObject({
  credentialId: CredentialIdSchema,
});
const secret = z
  .string()
  .min(1)
  .max(4096)
  .regex(/^[!-~]+$/);
export const CreateCredentialSchema = z.strictObject({
  name: z
    .string()
    .trim()
    .min(1)
    .max(80)
    .regex(/^[^\p{Cc}]+$/u),
  kind: CredentialKindSchema.exclude(["googleOAuth", "microsoftOAuth"]),
  secret,
});
export const CredentialRevisionSchema = z.strictObject({
  revision: z.int().positive().max(2147483646),
});
export const RevokeCredentialSchema = CredentialRevisionSchema;
export const ReplaceCredentialSchema = RevokeCredentialSchema.extend({
  secret,
});
export interface CredentialMetadata {
  oauth?: OAuthMetadata;
  id: string;
  name: string;
  kind: CredentialKind;
  revision: number;
  createdAt: string;
  updatedAt: string;
  revokedAt: string | null;
}
export const GitHubDiscoveryQuery = z.strictObject({
  repository: z.string().max(140),
  page: z.int().min(1).max(1000),
});
export const SlackChannelQuery = z.strictObject({
  privateOnly: z.boolean(),
  cursor: z.string().max(2048),
});
export interface SlackChannelPage {
  channels: { id: string; name: string }[];
  next: string;
}
export interface CredentialList {
  enabled: boolean;
  credentials: CredentialMetadata[];
}
export interface CredentialUse {
  nodes: {
    key: string;
    label: string;
    kind:
      | "httpRequest"
      | "webhook"
      | "waitForWebhook"
      | ConnectorKind
      | "redis"
      | "mongodb"
      | "mysql"
      | "postgres"
      | "driveTrigger"
      | "gmailTrigger"
      | "sheetsTrigger"
      | "googleDrive"
      | "googleSheets"
      | "gmailSend"
      | "slackSend"
      | "github"
      | "redisTrigger"
      | "rabbitmqTrigger"
      | "kafkaTrigger"
      | "telegramTrigger"
      | "s3Trigger"
      | "mongodbTrigger"
      | "mysqlTrigger"
      | "postgresTrigger"
      | "githubTrigger";
  }[];
  credentialId: string;
  workflowId: string;
  name: string;
  version: number;
  published: boolean;
}
export {
  acceptsActionCredential,
  isOAuthAction,
  oauthActions,
  oauthCatalog,
} from "@workflow/types";
export const OAuthProviderSchema = z.enum(oauthProviderIds);
export type OAuthProvider = z.infer<typeof OAuthProviderSchema>;
export type GoogleAction = keyof typeof googleScopes;
export function isGoogleAction(kind: string): kind is GoogleAction {
  return Object.hasOwn(googleScopes, kind);
}
export function supportsGoogleAction(
  row: {
    kind: CredentialMetadata["kind"];
    oauth?: CredentialMetadata["oauth"] | null;
  },
  kind: GoogleAction,
) {
  return (
    row.kind === "googleOAuth" &&
    row.oauth?.provider === "google" &&
    supportsOAuthAction(row.oauth, kind)
  );
}
const googleService = z.enum(
  Object.keys(googleServices) as (keyof typeof googleServices)[],
);
export type GoogleService = z.infer<typeof googleService>;
const selection = {
  service: googleService.optional(),
  services: z
    .array(googleService)
    .min(1)
    .max(googleService.options.length)
    .optional(),
};
function validSelection({
  provider,
  service,
  services,
}: {
  provider: OAuthProvider;
  service?: GoogleService;
  services?: GoogleService[];
}) {
  if (!service && !services) return true;
  return (
    provider === "google" &&
    (!services || (!service && new Set(services).size === services.length))
  );
}
export interface OAuthHealth {
  status: "connected" | "reconnect" | "revoked" | "unavailable";
  checkedAt: string;
}
export interface OAuthOption {
  service?: GoogleService;
  id: OAuthProvider;
  scopes: string[];
  origin: string;
}
const proof = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
export const StartOAuthSchema = z
  .strictObject({
    provider: OAuthProviderSchema,
    binding: proof,
    ...selection,
    incremental: z.literal(true).optional(),
    origin: z.string().max(2048),
    reconnect: z
      .strictObject({
        credentialId: CredentialIdSchema,
        revision: z.int().positive(),
      })
      .optional(),
  })
  .refine(validSelection)
  .refine(
    (r) =>
      !r.incremental ||
      (r.provider === "google" && !!r.reconnect && !r.service),
  );
export const FinishOAuthSchema = z
  .strictObject({
    provider: OAuthProviderSchema,
    binding: proof,
    ...selection,
    state: proof,
    code: z.string().max(1024),
  })
  .refine(validSelection);

const databaseIdentifier = z.string().regex(/^[A-Za-z_][A-Za-z0-9_]{0,62}$/);
export const PostgresDiscoverySchema = z
  .strictObject({
    schema: databaseIdentifier.optional(),
    table: databaseIdentifier.optional(),
    polling: z.literal(true).optional(),
  })
  .refine(
    ({ schema, table, polling }) =>
      (!table || !!schema) && (!polling || !!table),
  );
export type PostgresDiscovery = z.infer<typeof PostgresDiscoverySchema>;
export interface PostgresCatalog {
  source?: { key: string | null; timestamps: string[] };
  names: string[];
  truncated: boolean;
}

export const MysqlDiscoverySchema = PostgresDiscoverySchema;
export type MysqlDiscovery = PostgresDiscovery;
export type MysqlCatalog = PostgresCatalog;

export const MongodbDiscoverySchema = z.strictObject({
  collection: z
    .string()
    .regex(/^[a-zA-Z_][a-zA-Z0-9_-]{0,62}$/)
    .optional(),
});
export type MongodbDiscovery = z.infer<typeof MongodbDiscoverySchema>;
export interface MongodbCatalog {
  database: string;
  collections: string[];
  fields: string[];
}

export const RedisDiscoverySchema = z.strictObject({
  key: z
    .string()
    .regex(/^[A-Za-z0-9_:./-]{1,256}$/)
    .optional(),
});
export type RedisDiscovery = z.infer<typeof RedisDiscoverySchema>;
export interface RedisCatalog {
  allowWrites: boolean;
  allowPublish: boolean;
  allowScan: boolean;
  type?: string;
  ttl?: number;
}
