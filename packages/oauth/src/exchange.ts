import type { Provider } from "./registry";
import { OAuthError, object, parseTokens, type Tokens } from "./tokens";
export type Transport = (url: string, init: RequestInit) => Promise<Response>;
export async function providerRequest(
  url: string,
  options: RequestInit,
  transport: Transport = fetch,
) {
  try {
    const res = await transport(url, {
      ...options,
      signal: AbortSignal.timeout(10000),
      redirect: "error",
      credentials: "omit",
    });
    if (!res.ok || !res.body) {
      await res.body?.cancel();
      throw new OAuthError();
    }
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > 65536) throw new OAuthError();
        chunks.push(value);
      }
    } finally {
      await reader.cancel();
    }
    const data = object(JSON.parse(Buffer.concat(chunks).toString("utf8")));
    if (data.error || data.ok === false) throw new OAuthError();
    return data;
  } catch {
    throw new OAuthError();
  }
}
export async function exchange(
  provider: Provider,
  fields: Record<string, string>,
  previous?: Tokens,
  transport?: Transport,
) {
  const body = new URLSearchParams(fields);
  const headers: Record<string, string> = {
    Accept: "application/json",
    "Content-Type": "application/x-www-form-urlencoded",
    "User-Agent": "orCause-Workflows",
  };
  if (provider.clientAuth === "basic")
    headers.Authorization = `Basic ${Buffer.from(`${provider.clientId}:${provider.secret}`).toString("base64")}`;
  else {
    body.set("client_id", provider.clientId);
    body.set("client_secret", provider.secret);
  }
  const response = await providerRequest(
    provider.token,
    { method: "POST", body: body.toString(), headers },
    transport,
  );
  if (
    provider.id === "slack" &&
    (response.ok !== true || response.token_type !== "bot")
  )
    throw new OAuthError();
  if (provider.id === "github" && response.token_type !== "bearer")
    throw new OAuthError();
  const tokens = parseTokens(response, Date.now(), previous);
  if (provider.id === "google") {
    if (
      typeof response.token_type !== "string" ||
      response.token_type.toLowerCase() !== "bearer" ||
      !tokens.expiresAt ||
      !tokens.refresh
    )
      throw new OAuthError();
    tokens.scopes = [
      ...new Set(
        tokens.scopes.map((scope) =>
          scope === "https://www.googleapis.com/auth/userinfo.email"
            ? "email"
            : scope,
        ),
      ),
    ];
    if (
      tokens.scopes.some((scope) => !provider.scopes.includes(scope)) ||
      provider.scopes.some((scope) => !tokens.scopes.includes(scope))
    )
      throw new OAuthError();
  }
  if (
    [tokens.access, tokens.refresh, provider.secret].some(
      (secret) =>
        secret && tokens.scopes.some((scope) => scope.includes(secret)),
    )
  )
    throw new OAuthError();
  // Consent can be narrower than requested. GitHub normalizes nested scopes.
  if (
    !previous &&
    provider.scopes.some(
      (scope) =>
        !tokens.scopes.includes(scope) &&
        !(
          provider.id === "github" &&
          scope === "public_repo" &&
          tokens.scopes.includes("repo")
        ),
    )
  )
    throw new OAuthError();
  if (previous && (!tokens.refresh || !tokens.expiresAt))
    throw new OAuthError();
  return tokens;
}
export function needsRefresh(tokens: Tokens, now = Date.now()) {
  return tokens.expiresAt !== null && tokens.expiresAt <= now + 60000;
}
export async function refresh(
  provider: Provider,
  tokens: Tokens,
  transport?: Transport,
) {
  if (!needsRefresh(tokens)) return tokens;
  if (
    !tokens.refresh ||
    (tokens.refreshExpiresAt !== null && tokens.refreshExpiresAt <= Date.now())
  )
    throw new OAuthError();
  return exchange(
    provider,
    { grant_type: "refresh_token", refresh_token: tokens.refresh },
    tokens,
    transport,
  );
}
