import { request } from "./client";
export function startOAuth(body: unknown) {
  return request<{ url: string; services?: string[] }>(
    "credentials/oauth/start",
    "POST",
    body,
  );
}
export function completeOAuth(body: unknown) {
  return request<{ id: string }>(
    "credentials/oauth/callback",
    "POST",
    body,
    25000,
  );
}
