import {
  type CredentialMetadata,
  type OAuthOption,
  oauthCatalog,
} from "@workflow/contracts";
import { Button } from "@workflow/ui";
import {
  Activity,
  AtSign,
  CheckCircle2,
  GitBranch,
  Grid2X2,
  MessagesSquare,
  NotebookText,
  TriangleAlert,
} from "lucide-react";
import { checkOAuthConnection } from "../../lib/api/credentials";
import { workflowKeys } from "../../lib/query/keys";
import { useApiMutation } from "../../lib/query/useApi";
import { GoogleConnection, googleAccess } from "./GoogleConnection";

const icons = {
  microsoft: Grid2X2,
  notion: NotebookText,
  github: GitBranch,
  slack: MessagesSquare,
  google: AtSign,
};
const scopeNames: Record<string, string> = {
  "User.Read": "Read your Microsoft profile",
  repo: "Public and private repositories",
  public_repo: "Public repositories",
  "chat:write": "Send messages",
  "channels:read": "Browse public channels",
  "groups:read": "Browse private channels",
};
function describe(scopes: string[]) {
  return scopes
    .map((s) => (Object.hasOwn(scopeNames, s) ? scopeNames[s] : s))
    .join(" · ");
}
export function Connect({
  option,
  row,
}: {
  option: OAuthOption;
  row?: CredentialMetadata;
}) {
  if (typeof window !== "undefined" && window.location.origin !== option.origin)
    return (
      <a className="text-xs underline" href={`${option.origin}/credentials`}>
        Open {oauthCatalog[option.id].name} setup at {option.origin}
      </a>
    );
  if (option.id === "google") return <GoogleConnection row={row} />;
  return (
    <form method="post" action={`/oauth/start/${option.id}`}>
      {row && (
        <>
          <input type="hidden" name="credentialId" value={row.id} />
          <input type="hidden" name="revision" value={row.revision} />
        </>
      )}
      <Button type="submit" variant="outline" size="sm">
        {row ? "Reconnect" : "Connect"} {oauthCatalog[option.id].name}
      </Button>
    </form>
  );
}

export function ConnectedApps({ options }: { options: OAuthOption[] }) {
  return (
    <section
      aria-label="Connected apps"
      className="mb-5 divide-y divide-border-subtle overflow-hidden rounded-lg border"
    >
      <h2 className="bg-muted/30 px-4 py-3 text-sm font-medium">
        Connect an account
      </h2>
      {options
        .filter((option) => !option.service)
        .map((option) => {
          const Icon = icons[option.id];
          return (
            <div
              key={option.id}
              className="flex flex-wrap items-center justify-between gap-3 p-4"
            >
              <div className="flex min-w-0 items-center gap-3">
                <Icon
                  className="size-5 shrink-0 text-muted-foreground"
                  aria-hidden
                />
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold">
                    {oauthCatalog[option.id].name}
                  </h3>
                  <p className="mt-1 break-words text-xs leading-relaxed text-muted-foreground">
                    {option.id === "google"
                      ? "Verify your email and choose the services this account can use."
                      : option.id === "notion"
                        ? "Choose pages in Notion. Only server-approved pages can be used."
                        : describe(option.scopes)}
                  </p>
                </div>
              </div>
              <Connect option={option} />
            </div>
          );
        })}
    </section>
  );
}
export function AccessSummary({ row }: { row: CredentialMetadata }) {
  const grant = row.oauth;
  if (!grant) return null;
  const expired = grant.expiresAt !== null && grant.expiresAt <= Date.now();
  return (
    <div className="mt-2 grid gap-1 text-xs leading-relaxed">
      <span className="break-words">
        <span className="text-muted-foreground">Access · </span>
        {grant.provider === "google"
          ? googleAccess(row)
          : grant.provider === "notion"
            ? "Selected pages · " + grant.scopes[0]?.slice(7)
            : describe(grant.scopes)}
      </span>
      {grant.expiresAt !== null && (
        <span
          className={
            expired && !grant.refreshable
              ? "text-destructive"
              : "text-muted-foreground"
          }
        >
          {expired
            ? grant.refreshable
              ? "Renews on next use"
              : "Expired. Reconnect this account."
            : grant.refreshable
              ? "Automatic renewal"
              : "Reconnect by " + new Date(grant.expiresAt).toLocaleString()}
        </span>
      )}
    </div>
  );
}
const messages = {
  connected: "Identity verified",
  reconnect: "Reconnect the original account.",
  revoked: "Disconnected",
  unavailable: "Unable to verify. Retry or reconnect.",
};
export function AccountHealth({ row }: { row: CredentialMetadata }) {
  const check = useApiMutation(checkOAuthConnection, [
    workflowKeys.credentials,
  ]);
  const result = check.data;
  const ok = result?.status === "connected";
  const Icon = ok ? CheckCircle2 : TriangleAlert;
  return (
    <div className="grid min-w-0 justify-items-start gap-1">
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={check.isPending}
        onClick={() => check.mutate([row.id, row.revision])}
      >
        <Activity aria-hidden />
        {check.isPending ? "Checking…" : "Test connection"}
      </Button>
      <div role="status" className="max-w-52 text-xs">
        {check.error ? (
          <span className="text-destructive">
            Refresh credentials and try again.
          </span>
        ) : (
          result && (
            <span className={ok ? "text-success" : "text-muted-foreground"}>
              <Icon className="mr-1 inline size-3" aria-hidden />
              {messages[result.status]}{" "}
              <time dateTime={result.checkedAt}>
                {new Date(result.checkedAt).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </time>
            </span>
          )
        )}
      </div>
    </div>
  );
}
