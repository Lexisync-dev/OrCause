import { createHash, randomBytes } from "node:crypto";
import type { Provider } from "./registry";
import { OAuthError } from "./tokens";

function hash(...parts: string[]) {
  return createHash("sha256").update(JSON.stringify(parts)).digest("base64url");
}
function proof(provider: Provider, state: string, binding: string) {
  if (!/^[\w-]{43}$/.test(state) || !/^[\w-]{43}$/.test(binding))
    throw new OAuthError();
  const { id, clientId, redirect, scopes } = provider;
  const context = [id, clientId, redirect, scopes.join(","), state, binding];
  if (redirect !== provider.origin + "/oauth/callback/" + id)
    context.push(provider.origin);
  return {
    digest: hash("state", ...context),
    verifier: hash("pkce", ...context),
  };
}
export function beginAuthorization(provider: Provider, binding: string) {
  const state = randomBytes(32).toString("base64url");
  const { digest, verifier } = proof(provider, state, binding);
  const url = new URL(provider.authorize);
  url.search = new URLSearchParams({
    state,
    client_id: provider.clientId,
    redirect_uri: provider.redirect,
    ...(provider.id === "notion"
      ? { response_type: "code", owner: "user" }
      : { scope: provider.scopes.join(provider.separator) }),
  }).toString();
  if (provider.id === "microsoft") {
    url.searchParams.set("response_type", "code");
    url.searchParams.set("response_mode", "query");
    url.searchParams.set(
      "scope",
      ["offline_access", ...provider.scopes].join(" "),
    );
  }
  if (provider.id === "google") {
    url.searchParams.set("response_type", "code");
    url.searchParams.set("access_type", "offline");
    url.searchParams.set("prompt", "consent");
  }
  if (provider.pkce) {
    url.searchParams.set("code_challenge_method", "S256");
    url.searchParams.set(
      "code_challenge",
      createHash("sha256").update(verifier).digest("base64url"),
    );
  }
  return { digest, url: url.href };
}
export async function finishAuthorization<T>(
  provider: Provider,
  state: string,
  binding: string,
  code: string,
  consume: (digest: string) => Promise<T | undefined>,
) {
  const { digest, verifier } = proof(provider, state, binding);
  const pending = await consume(digest);
  if (
    !pending ||
    !(
      provider.id === "google"
        ? /^[-A-Za-z0-9._~/]{1,1024}$/
        : /^[-A-Za-z0-9._~]{1,1024}$/
    ).test(code)
  )
    throw new OAuthError();
  const fields: Record<string, string> = {
    code,
    redirect_uri: provider.redirect,
  };
  if (
    provider.id === "microsoft" ||
    provider.id === "google" ||
    provider.id === "notion"
  )
    fields.grant_type = "authorization_code";
  if (provider.pkce) fields.code_verifier = verifier;
  return { pending, fields };
}
