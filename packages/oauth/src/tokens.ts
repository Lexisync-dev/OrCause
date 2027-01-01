import { googleServices } from "@workflow/types";

const serviceScopes = new Set<string>(Object.values(googleServices));

export type { ProviderId } from "@workflow/types";
export interface Tokens {
  access: string;
  notionSubject?: string;
  refresh?: string;
  expiresAt: number | null;
  refreshExpiresAt: number | null;
  scopes: string[];
}
export class OAuthError extends Error {
  constructor() {
    super("Authorization failed. Reconnect the account.");
  }
}
export function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new OAuthError();
  return value as Record<string, unknown>;
}
function token(value: unknown) {
  if (typeof value !== "string" || !/^[!-~]{1,2048}$/.test(value))
    throw new OAuthError();
  return value;
}
function expiry(value: unknown, now: number) {
  if (value === undefined) return null;
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value <= 0 ||
    value > 315360000
  )
    throw new OAuthError();
  return now + value * 1000;
}
export function parseTokens(
  response: unknown,
  now = Date.now(),
  previous?: Tokens,
): Tokens {
  const row = object(response);
  if (row.error || row.ok === false) throw new OAuthError();
  const scopes =
    row.scope === undefined
      ? (previous?.scopes ?? [])
      : typeof row.scope === "string"
        ? [...new Set(row.scope.split(/[,\s]+/).filter(Boolean))]
        : null;
  if (
    !scopes ||
    scopes.length > 64 ||
    scopes.some(
      (s) =>
        !/^[-a-zA-Z0-9:._]{1,80}$/.test(s) &&
        !serviceScopes.has(s) &&
        s !== "https://www.googleapis.com/auth/userinfo.email",
    )
  )
    throw new OAuthError();
  return {
    access: token(row.access_token),
    refresh:
      row.refresh_token === undefined
        ? previous?.refresh
        : token(row.refresh_token),
    expiresAt: expiry(row.expires_in, now),
    refreshExpiresAt:
      row.refresh_token_expires_in === undefined &&
      row.refresh_token === undefined
        ? (previous?.refreshExpiresAt ?? null)
        : expiry(row.refresh_token_expires_in, now),
    scopes,
  };
}
