"use server";

import {
  CredentialIdSchema,
  type CredentialList,
  type CredentialMetadata,
  type CredentialUse,
  type OAuthHealth,
  type OAuthOption,
  type SlackChannelPage,
} from "@workflow/contracts";
import { type ConnectorKind, isConnector } from "@workflow/node-definitions";
import { request } from "./client";

export async function oauthProviders() {
  return request<OAuthOption[]>("credentials/oauth/providers");
}
export async function checkOAuthConnection(id: string, revision: number) {
  if (!CredentialIdSchema.safeParse(id).success)
    return { error: "Invalid credential ID." };
  return request<OAuthHealth>(
    `credentials/oauth/${id}/health`,
    "POST",
    { revision },
    25000,
  );
}
export async function listCredentials() {
  return request<CredentialList>("credentials");
}

export async function saveCredential(id: string | null, body: unknown) {
  if (id === null)
    return request<CredentialMetadata>("credentials", "POST", body);
  if (!CredentialIdSchema.safeParse(id).success)
    return { error: "Invalid credential ID." };
  return request<CredentialMetadata>(`credentials/${id}`, "PUT", body);
}

export async function revokeCredential(id: string, revision: number) {
  if (!CredentialIdSchema.safeParse(id).success)
    return { error: "Invalid credential ID." };
  return request<CredentialMetadata>(`credentials/${id}/revoke`, "POST", {
    revision,
  });
}
export async function slackChannels(
  id: string,
  privateOnly: boolean,
  cursor: string,
) {
  if (!CredentialIdSchema.safeParse(id).success)
    return { error: "Invalid credential ID." };
  return request<SlackChannelPage>(`credentials/${id}/slack/channels`, "POST", {
    privateOnly,
    cursor,
  });
}
export async function testDatabaseCredential(
  id: string,
  provider: ConnectorKind | "postgres" | "mysql" | "mongodb" | "redis",
) {
  if (!CredentialIdSchema.safeParse(id).success)
    return { error: "Invalid credential ID." };
  return request<{ connected: boolean }>(
    isConnector(provider)
      ? `credentials/${id}/connector/${provider}/test`
      : `credentials/${id}/${provider}/test`,
    "POST",
    {},
  );
}
export async function testGitHubCredential(id: string) {
  if (!CredentialIdSchema.safeParse(id).success)
    return { error: "Invalid credential ID." };
  return request<{ login: string }>(
    `credentials/${id}/github/test`,
    "POST",
    {},
  );
}
export async function testSlackCredential(id: string) {
  if (!CredentialIdSchema.safeParse(id).success)
    return { error: "Invalid credential ID." };
  return request<{ connected: boolean; workspaceId: string }>(
    `credentials/${id}/slack/test`,
    "POST",
    {},
  );
}
export async function credentialUsage() {
  return request<CredentialUse[]>("credentials/usage");
}
export async function githubOptions(
  id: string,
  repository: string,
  page: number,
) {
  if (!CredentialIdSchema.safeParse(id).success)
    return { error: "Invalid credential ID." };
  return request<{ items: string[]; next: number | null }>(
    `credentials/${id}/github/options`,
    "POST",
    { repository, page },
  );
}

export async function databaseCatalog(
  provider: ConnectorKind | "postgres" | "mysql",
  id: string,
  query: import("@workflow/contracts").PostgresDiscovery,
) {
  if (!CredentialIdSchema.safeParse(id).success)
    return { error: "Invalid credential ID." };
  return request<import("@workflow/contracts").PostgresCatalog>(
    `credentials/${id}/${provider}/catalog`,
    "POST",
    query,
  );
}
export async function mongodbCatalog(
  id: string,
  query: import("@workflow/contracts").MongodbDiscovery,
) {
  if (!CredentialIdSchema.safeParse(id).success)
    return { error: "Invalid credential ID." };
  return request<import("@workflow/contracts").MongodbCatalog>(
    `credentials/${id}/mongodb/catalog`,
    "POST",
    query,
  );
}
export async function redisCatalog(
  id: string,
  query: import("@workflow/contracts").RedisDiscovery,
) {
  if (!CredentialIdSchema.safeParse(id).success)
    return { error: "Invalid credential ID." };
  return request<import("@workflow/contracts").RedisCatalog>(
    `credentials/${id}/redis/catalog`,
    "POST",
    query,
  );
}
