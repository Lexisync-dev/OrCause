export const oauthProviderIds = ["github", "slack", "google"] as const;
export type ProviderId = (typeof oauthProviderIds)[number];
export const oauthCatalog = {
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
