export const oauthProviderIds = [
  "github",
  "slack",
  "google",
  "microsoft",
  "notion",
] as const;
export type ProviderId = (typeof oauthProviderIds)[number];
export const oauthCatalog = {
  microsoft: {
    name: "Microsoft",
    kind: "microsoftOAuth",
    authorize: "https://login.microsoftonline.com/common/oauth2/v2.0/authorize",
  },
  notion: {
    name: "Notion",
    kind: "notion",
    authorize: "https://api.notion.com/v1/oauth/authorize",
  },
  github: {
    name: "GitHub",
    kind: "githubPat",
    authorize: "https://github.com/login/oauth/authorize",
  },
  slack: {
    name: "Slack",
    kind: "slackBot",
    authorize: "https://slack.com/oauth/v2/authorize",
  },
  google: {
    name: "Google",
    kind: "googleOAuth",
    authorize: "https://accounts.google.com/o/oauth2/v2/auth",
  },
} as const satisfies Record<
  ProviderId,
  { name: string; kind: string; authorize: string }
>;
export interface OAuthMetadata {
  provider: ProviderId;
  subject: string;
  account: string;
  scopes: string[];
  expiresAt: number | null;
  refreshable: boolean;
}

export const googleServices = {
  sheets: "https://www.googleapis.com/auth/spreadsheets",
  gmail: "https://www.googleapis.com/auth/gmail.send",
  drive: "https://www.googleapis.com/auth/drive.file",
  calendar: "https://www.googleapis.com/auth/calendar.readonly",
  gmailMetadata: "https://www.googleapis.com/auth/gmail.metadata",
} as const;
export type GoogleService = keyof typeof googleServices;
export const googleScopes = {
  driveTrigger: googleServices.drive,
  gmailTrigger: googleServices.gmailMetadata,
  sheetsTrigger: googleServices.sheets,
  googleDrive: googleServices.drive,
  googleSheets: googleServices.sheets,
  gmailSend: googleServices.gmail,
} as const;
export const oauthActions = {
  notion: { provider: "notion", scopes: [] },
  github: { provider: "github", scopes: ["public_repo"] },
  slackSend: { provider: "slack", scopes: ["chat:write"] },
  driveTrigger: { provider: "google", scopes: [googleScopes.driveTrigger] },
  gmailTrigger: { provider: "google", scopes: [googleScopes.gmailTrigger] },
  sheetsTrigger: { provider: "google", scopes: [googleScopes.sheetsTrigger] },
  googleDrive: { provider: "google", scopes: [googleScopes.googleDrive] },
  googleSheets: { provider: "google", scopes: [googleScopes.googleSheets] },
  gmailSend: { provider: "google", scopes: [googleScopes.gmailSend] },
} as const satisfies Record<
  string,
  { provider: ProviderId; scopes: readonly string[] }
>;
export type OAuthAction = keyof typeof oauthActions;
export function coversScopes(
  provider: ProviderId,
  granted: readonly string[],
  required: readonly string[],
) {
  return required.every(
    (scope) =>
      granted.includes(scope) ||
      (provider === "github" &&
        scope === "public_repo" &&
        granted.includes("repo")),
  );
}
export function supportsOAuthAction(
  grant: Pick<OAuthMetadata, "provider" | "scopes">,
  action: OAuthAction,
) {
  if (!Object.hasOwn(oauthActions, action)) return false;
  const requirement = oauthActions[action];
  if (
    action === "notion" &&
    (grant.scopes.length !== 1 ||
      !/^target:[a-zA-Z_][a-zA-Z0-9_-]{0,62}$/.test(grant.scopes[0]))
  )
    return false;
  return (
    grant.provider === requirement.provider &&
    coversScopes(grant.provider, grant.scopes, requirement.scopes)
  );
}

export function isOAuthAction(action: string): action is OAuthAction {
  return Object.hasOwn(oauthActions, action);
}
export function acceptsActionCredential(
  action: OAuthAction,
  credential: {
    kind: string;
    oauth?: Pick<OAuthMetadata, "provider" | "scopes"> | null;
  },
) {
  if (!isOAuthAction(action)) return false;
  const provider = oauthActions[action].provider;
  if (credential.kind !== oauthCatalog[provider].kind) return false;
  return credential.oauth
    ? supportsOAuthAction(credential.oauth, action)
    : provider !== "google";
}
