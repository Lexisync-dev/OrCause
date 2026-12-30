export interface OAuthMetadata {
  provider: "github" | "slack";
  subject: string;
  account: string;
  scopes: string[];
  expiresAt: number | null;
  refreshable: boolean;
}
