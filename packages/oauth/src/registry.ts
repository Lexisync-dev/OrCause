import { oauthCatalog, oauthProviderIds } from "@workflow/types";
import { OAuthError, type ProviderId } from "./tokens";
export const providers = {
  google: {
    ...oauthCatalog.google,
    clientAuth: "body",
    allowLocal: true,
    separator: " ",
    token: "https://oauth2.googleapis.com/token",
    pkce: true,
  },
  github: {
    ...oauthCatalog.github,
    clientAuth: "body",
    allowLocal: true,
    separator: " ",
    token: "https://github.com/login/oauth/access_token",
    pkce: true,
  },
  slack: {
    ...oauthCatalog.slack,
    clientAuth: "basic",
    allowLocal: false,
    separator: ",",
    token: "https://slack.com/api/oauth.v2.access",
    pkce: false,
  },
} as const;
export type Environment = Record<string, string | undefined>;
export const googleServices = {
  sheets: "https://www.googleapis.com/auth/spreadsheets",
  gmail: "https://www.googleapis.com/auth/gmail.send",
} as const;
export type GoogleService = keyof typeof googleServices;
const serviceNames = Object.keys(googleServices) as GoogleService[];
export function servicesFor(scopes: string[]) {
  return serviceNames.filter((key) => scopes.includes(googleServices[key]));
}
export function configuration(
  id: ProviderId,
  env: Environment = process.env,
  selection?: GoogleService | GoogleService[],
) {
  const services =
    selection === undefined
      ? []
      : Array.isArray(selection)
        ? selection
        : [selection];
  if (
    (services.length && id !== "google") ||
    new Set(services).size !== services.length ||
    services.some((key) => !serviceNames.includes(key))
  )
    throw new OAuthError();
  if (!Object.hasOwn(providers, id)) throw new OAuthError();
  const prefix = `OAUTH_${id.toUpperCase()}`;
  const clientId = env[`${prefix}_CLIENT_ID`]?.trim(),
    secret = env[`${prefix}_CLIENT_SECRET`]?.trim();
  const origin = env.OAUTH_WEB_ORIGIN;
  if (
    !origin ||
    !clientId ||
    !secret ||
    !/^[a-zA-Z0-9_.-]{1,150}$/.test(clientId)
  )
    throw new OAuthError();
  const url = new URL(origin);
  if (
    url.origin !== origin ||
    !(
      url.protocol === "https:" ||
      (providers[id].allowLocal &&
        env.WORKFLOW_ENV === "local" &&
        url.protocol === "http:" &&
        ["localhost", "127.0.0.1"].includes(url.hostname))
    )
  )
    throw new OAuthError();
  const scopes =
    id === "google"
      ? [
          "openid",
          "email",
          ...serviceNames
            .filter((key) => services.includes(key))
            .map((key) => googleServices[key]),
        ]
      : id === "github"
        ? [env.OAUTH_GITHUB_SCOPE || "public_repo"]
        : [
            "chat:write",
            "channels:read",
            ...(env.OAUTH_SLACK_PRIVATE === "true" ? ["groups:read"] : []),
          ];
  if (id === "github" && !["repo", "public_repo"].includes(scopes[0]))
    throw new OAuthError();
  return {
    ...providers[id],
    id,
    clientId,
    secret,
    origin,
    scopes,
    redirect: `${origin}/oauth/callback/${id}`,
  };
}
export type Provider = ReturnType<typeof configuration>;
export function availableProviders(env: Environment = process.env) {
  return oauthProviderIds.flatMap((id) => {
    try {
      const { origin, scopes } = configuration(id, env);
      return [
        { id, origin, scopes },
        ...(id === "google"
          ? serviceNames.map((service) => ({
              id,
              origin,
              service,
              scopes: configuration(id, env, service).scopes,
            }))
          : []),
      ];
    } catch {
      return [];
    }
  });
}
