export interface OAuthMetadata {
  provider: "github" | "slack" | "google";
  subject: string;
  account: string;
  scopes: string[];
  expiresAt: number | null;
  refreshable: boolean;
}
