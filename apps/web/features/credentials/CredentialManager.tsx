"use client";
import { useQueryClient } from "@tanstack/react-query";
import type { CredentialMetadata, OAuthOption } from "@workflow/contracts";
import { connectorKinds, isConnector } from "@workflow/node-definitions";
import {
  ActionToolbar,
  Button,
  Choice,
  ChoiceOption,
  Input,
  Label,
  PageHeader,
  ResourceState,
  SearchField,
  SecretInput,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  toast,
} from "@workflow/ui";
import {
  Copy,
  Fingerprint,
  KeyRound,
  Plus,
  RefreshCw,
  RotateCw,
  ShieldAlert,
  Trash2,
  Webhook,
} from "lucide-react";
import Link from "next/link";
import { type FormEvent, useState } from "react";
import { useContentTransition } from "../../components/shared/useContentTransition";
import { WorkspaceDetails } from "../../components/shared/WorkspaceDetails";
import {
  credentialUsage,
  oauthProviders,
  revokeCredential,
  saveCredential,
} from "../../lib/api/credentials";
import { workflowKeys } from "../../lib/query/keys";
import { useCredentials } from "../../lib/query/resources";
import { useApiQuery } from "../../lib/query/useApi";
import { ConnectionTest } from "./ConnectionTest";
import { CredentialUsage } from "./CredentialUsage";
import { GoogleConnection, googleAccess } from "./GoogleConnection";
import {
  DatabaseTest,
  GitHubTest,
  GoogleTest,
  SlackTest,
} from "./ProviderTest";

type Edit =
  { mode: "add" } | { mode: "replace" | "revoke"; row: CredentialMetadata };
const titles = {
  add: "Add credential",
  replace: "Replace secret",
  revoke: "Revoke credential",
};
const kinds = {
  rabbitmq: "RabbitMQ",
  kafka: "Kafka",
  s3: "Amazon S3",
  discord: "Discord",
  notion: "Notion",
  telegram: "Telegram",
  redis: "Redis",
  mongodb: "MongoDB",
  mysql: "MySQL",
  postgres: "PostgreSQL",
  googleOAuth: "Google account",
  githubPat: "GitHub personal access token",
  slackBot: "Slack bot token",
  apiKey: "API key",
  bearer: "Bearer token",
  webhook: "Webhook secret",
};

const icons = {
  rabbitmq: KeyRound,
  kafka: KeyRound,
  s3: KeyRound,
  discord: KeyRound,
  notion: KeyRound,
  telegram: KeyRound,
  redis: KeyRound,
  mongodb: KeyRound,
  mysql: KeyRound,
  postgres: KeyRound,
  googleOAuth: KeyRound,
  githubPat: KeyRound,
  slackBot: KeyRound,
  apiKey: KeyRound,
  bearer: Fingerprint,
  webhook: Webhook,
};
const due = (row: CredentialMetadata) =>
  !row.revokedAt && Date.now() - Date.parse(row.updatedAt) > 90 * 86400000;
const providerNames = { google: "Google", github: "GitHub", slack: "Slack" };
function Connect({
  option,
  row,
}: {
  option: OAuthOption;
  row?: CredentialMetadata;
}) {
  if (typeof window !== "undefined" && window.location.origin !== option.origin)
    return (
      <a className="text-xs underline" href={`${option.origin}/credentials`}>
        Open {providerNames[option.id]} setup at {option.origin}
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
        {row ? "Reconnect" : "Connect"} {providerNames[option.id]}
      </Button>
    </form>
  );
}
export function CredentialManager({
  selected = "",
  result,
}: {
  selected?: string;
  result?: "connected" | "failed";
}) {
  const providers = useApiQuery(["oauth-providers"], oauthProviders);
  const client = useQueryClient();
  const query = useCredentials();
  const [type, filterType] = useState("");
  const [state, filterState] = useState("");
  const list = useContentTransition<HTMLUListElement>(type + state);

  const [edit, setEdit] = useState<Edit | null>(null);
  const [busy, setBusy] = useState(false);
  const [search, filter] = useState(selected);
  const [kind, setKind] = useState<CredentialMetadata["kind"]>("apiKey");
  const usage = useApiQuery(["credential-usage"], credentialUsage, {
    gcTime: 0,
  });
  const dependencies =
    edit && edit.mode !== "add"
      ? usage.data?.filter((u) => u.credentialId === edit.row.id)
      : [];
  const rows = query.data?.credentials.filter(
    (r) =>
      (!type || r.kind === type) &&
      (!state ||
        (state === "review"
          ? due(r)
          : state === "revoked"
            ? !!r.revokedAt
            : !r.revokedAt)) &&
      [
        r.name,
        r.id,
        r.oauth?.account,
        r.oauth ? "OAuth" : "",
        kinds[r.kind],
        r.revokedAt ? "revoked" : "active",
      ]
        .join(" ")
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  const [error, setError] = useState("");
  function close() {
    setEdit(null);
    setError("");
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!edit || busy) return;
    const data = new FormData(event.currentTarget);
    if (data.has("target")) {
      data.set("secret", `${data.get("target")}:${data.get("secret")}`);
      data.delete("target");
    }
    // Keep secret values out of React state and the query/mutation cache.
    const input = event.currentTarget.elements.namedItem("secret");
    if (input instanceof HTMLInputElement) input.value = "";
    setBusy(true);
    setError("");
    try {
      const result =
        edit.mode === "revoke"
          ? await revokeCredential(edit.row.id, edit.row.revision)
          : edit.mode === "replace"
            ? await saveCredential(edit.row.id, {
                revision: edit.row.revision,
                secret: data.get("secret"),
              })
            : await saveCredential(null, Object.fromEntries(data));
      if ("error" in result) setError(result.error);
      else {
        toast.success(
          edit.mode === "add"
            ? "Credential added"
            : edit.mode === "replace"
              ? "Secret replaced"
              : "Credential revoked",
        );
        if (edit.mode === "add") {
          filter("");
          filterState("");
          filterType("");
        }
        void client.invalidateQueries({ queryKey: workflowKeys.dependencies });
        close();
      }
    } catch {
      setError("Could not confirm the change. Refresh before trying again.");
    } finally {
      setBusy(false);
      void query.refetch();
    }
  }

  return (
    <>
      <PageHeader
        title="Credentials"
        description="Manage workspace keys and tokens. Saved secrets cannot be displayed."
      >
        <Button
          variant="ghost"
          size="icon"
          aria-label="Refresh credentials"
          disabled={query.isFetching}
          onClick={() => {
            void query.refetch();
            void usage.refetch();
          }}
        >
          <RefreshCw />
        </Button>
        <Button
          disabled={!query.data?.enabled}
          onClick={() => setEdit({ mode: "add" })}
        >
          <Plus />
          Add credential
        </Button>
      </PageHeader>
      {result && (
        <p
          role="status"
          className={
            result === "connected"
              ? "text-sm text-success"
              : "text-sm text-destructive"
          }
        >
          {result === "connected"
            ? "Account connected. You can now use it in workflows."
            : "Could not connect the account. Check permissions and try again from this page."}
        </p>
      )}
      {providers.error && <p role="alert">Could not load OAuth providers.</p>}
      {providers.data?.length ? (
        <section
          aria-label="Connected apps"
          className="grid gap-3 sm:grid-cols-2"
        >
          {providers.data
            .filter((option) => !option.service)
            .map((option) => (
              <div
                key={option.id}
                className={
                  option.id === "google"
                    ? "grid gap-3 rounded-lg border p-4 sm:col-span-2"
                    : "flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4"
                }
              >
                <div>
                  <h2 className="text-sm font-medium">
                    {providerNames[option.id]} OAuth
                  </h2>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {option.id === "google"
                      ? "Choose services to use with one Google account."
                      : `Requests ${option.scopes.join(", ")}`}
                  </p>
                </div>
                <Connect option={option} />
              </div>
            ))}
        </section>
      ) : (
        providers.data && (
          <details className="text-xs text-muted-foreground">
            <summary className="cursor-pointer">Set up OAuth</summary>Configure
            a workspace origin, credential encryption and Google, GitHub or
            Slack app credentials on the server.
          </details>
        )
      )}
      <ActionToolbar variant="filters" aria-label="Credential filters">
        <SearchField
          label="Search credentials"
          placeholder="Name, type, status or ID"
          value={search}
          onChange={(e) => filter(e.target.value)}
        />
        <Choice
          aria-label="Credential type"
          value={type}
          onValueChange={filterType}
          className="w-full sm:w-44"
        >
          <ChoiceOption value="">All types</ChoiceOption>
          {Object.entries(kinds).map(([value, label]) => (
            <ChoiceOption key={value} value={value}>
              {label}
            </ChoiceOption>
          ))}
        </Choice>
        <Choice
          aria-label="Credential status"
          value={state}
          onValueChange={filterState}
          className="w-full sm:w-44"
        >
          <ChoiceOption value="">All statuses</ChoiceOption>
          <ChoiceOption value="active">Active</ChoiceOption>
          <ChoiceOption value="review">Review rotation</ChoiceOption>
          <ChoiceOption value="revoked">Revoked</ChoiceOption>
        </Choice>
      </ActionToolbar>
      {usage.error && (
        <Button onClick={() => void usage.refetch()}>
          Retry dependency lookup
        </Button>
      )}
      {query.isPending && (
        <ResourceState state="loading" title="Loading credentials…" />
      )}
      {query.error && (
        <ResourceState state="error" title={query.error.message} />
      )}
      {query.data && !query.data.enabled && (
        <p className="mb-4 rounded-xl bg-muted p-4 text-sm" role="status">
          Credential storage is disabled. Configure WORKFLOW_CREDENTIAL_KEYS on
          the API and worker to add or replace secrets.
        </p>
      )}
      {query.data && (
        <ul
          ref={list}
          className="divide-y overflow-hidden rounded-lg border bg-card"
        >
          {!rows?.length && (
            <li>
              <ResourceState
                className="border-0"
                state="empty"
                title={
                  search || state || type
                    ? "No matching credentials"
                    : "No credentials yet"
                }
              />
            </li>
          )}
          {rows?.map((row) => {
            const Icon = icons[row.kind];
            const uses = usage.data?.filter((u) => u.credentialId === row.id);
            return (
              <li
                key={row.id}
                className="flex flex-wrap items-start gap-3 px-4 py-4 hover:bg-muted/25"
              >
                <span className="grid size-9 place-items-center rounded-md border bg-background">
                  <Icon size={17} />
                </span>
                <div className="min-w-0 flex-1 basis-48">
                  <div className="flex flex-wrap items-center gap-x-3">
                    <h2 className="break-all text-sm font-semibold">
                      {row.name}
                    </h2>
                    <span
                      className={
                        row.revokedAt
                          ? "text-xs text-muted-foreground"
                          : "text-xs text-success"
                      }
                    >
                      {row.revokedAt ? "Revoked" : "Active"}
                    </span>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      title="Copy credential ID"
                      aria-label={`Copy ID for ${row.name}`}
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(row.id);
                          toast.success("Credential ID copied");
                        } catch {
                          toast.error(
                            "Copy unavailable. Expand usage to select the ID.",
                          );
                        }
                      }}
                    >
                      <Copy />
                    </Button>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {row.oauth
                      ? `${providerNames[row.oauth.provider]} OAuth · ${row.oauth.account}`
                      : kinds[row.kind]}{" "}
                    · Revision {row.revision} ·{" "}
                    {row.revokedAt ? "Revoked" : "Updated"}{" "}
                    {new Date(
                      row.revokedAt ?? row.updatedAt,
                    ).toLocaleDateString()}
                  </p>
                  {row.oauth && !row.revokedAt && (
                    <p className="mt-2 break-words text-xs text-muted-foreground">
                      Granted permissions ·{" "}
                      {row.kind === "googleOAuth"
                        ? googleAccess(row)
                        : row.oauth.scopes.join(", ") || "None reported"}
                      {row.oauth.expiresAt && (
                        <>
                          <br />
                          Access expires{" "}
                          {new Date(row.oauth.expiresAt).toLocaleString()} ·{" "}
                          {row.oauth.refreshable
                            ? "Refreshes on use"
                            : "Reconnect to renew"}
                        </>
                      )}
                    </p>
                  )}
                  {due(row) && (
                    <p className="mt-2 flex items-center gap-2 text-xs text-amber-700 dark:text-amber-300">
                      <ShieldAlert size={14} /> Review rotation · updated over
                      90 days ago
                    </p>
                  )}
                  <WorkspaceDetails
                    className="mt-2 text-xs"
                    label={
                      uses
                        ? `${uses.length} workflow ${uses.length === 1 ? "version" : "versions"} · ${uses.reduce((n, u) => n + u.nodes.length, 0)} nodes`
                        : "View usage"
                    }
                  >
                    <code className="mt-2 block select-all break-all text-muted-foreground">
                      {row.id}
                    </code>
                    {uses ? (
                      <>
                        <CredentialUsage items={uses} />
                        <Link
                          href={`/dependencies?impact=${row.id}`}
                          className="underline"
                        >
                          Trace current dependencies
                        </Link>
                      </>
                    ) : usage.error ? (
                      "Usage unavailable"
                    ) : (
                      "Loading usage…"
                    )}
                  </WorkspaceDetails>
                </div>
                {!row.revokedAt && (
                  <div className="flex flex-wrap gap-1">
                    {(isConnector(row.kind) ||
                      row.kind === "redis" ||
                      row.kind === "mongodb" ||
                      row.kind === "mysql" ||
                      row.kind === "postgres") &&
                      query.data.enabled && (
                        <DatabaseTest
                          provider={row.kind}
                          key={row.revision}
                          id={row.id}
                        />
                      )}
                    {row.kind === "googleOAuth" && query.data.enabled && (
                      <GoogleTest key={row.revision} id={row.id} />
                    )}
                    {row.kind === "githubPat" && query.data.enabled && (
                      <GitHubTest key={row.revision} id={row.id} />
                    )}
                    {row.kind === "slackBot" &&
                      !row.revokedAt &&
                      query.data.enabled && (
                        <SlackTest key={row.revision} id={row.id} />
                      )}
                    {row.kind !== "googleOAuth" &&
                      !isConnector(row.kind) &&
                      row.kind !== "redis" &&
                      row.kind !== "mongodb" &&
                      row.kind !== "mysql" &&
                      row.kind !== "postgres" &&
                      row.kind !== "webhook" &&
                      row.kind !== "githubPat" &&
                      row.kind !== "slackBot" &&
                      query.data.enabled && <ConnectionTest row={row} />}
                    {row.oauth ? (
                      providers.data?.map((option) =>
                        option.id === row.oauth?.provider && !option.service ? (
                          <Connect key={option.id} option={option} row={row} />
                        ) : null,
                      )
                    ) : (
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={!query.data.enabled}
                        onClick={() => {
                          setEdit({ mode: "replace", row });
                          void usage.refetch();
                        }}
                      >
                        <RotateCw />
                        Replace secret
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      title={
                        row.oauth ? "Disconnect account" : "Revoke credential"
                      }
                      aria-label={`${row.oauth ? "Disconnect" : "Revoke"} ${row.name}`}
                      className="text-destructive"
                      onClick={() => {
                        setEdit({ mode: "revoke", row });
                        void usage.refetch();
                      }}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <Sheet
        open={Boolean(edit)}
        onOpenChange={(open) => {
          if (!open && !busy) close();
        }}
      >
        {edit && (
          <SheetContent
            showCloseButton={!busy}
            className="gap-0 overflow-y-auto sm:max-w-md"
          >
            <SheetHeader className="border-b p-5 pr-10">
              <SheetTitle>
                {edit.mode === "revoke" && edit.row.oauth
                  ? "Disconnect account"
                  : titles[edit.mode]}
              </SheetTitle>
              <SheetDescription className="break-words">
                {edit.mode === "add"
                  ? "Choose a recognizable name. Keep sensitive information out of the name."
                  : edit.mode === "replace"
                    ? `Future uses of ${edit.row.name} will use the new secret.`
                    : `This permanently removes the stored secret for ${edit.row.name}. Workflows using it will lose access.`}
                {edit.mode === "revoke" &&
                  edit.row.oauth &&
                  " Disconnecting removes local access only. To withdraw the app grant, revoke it in your provider settings."}
              </SheetDescription>
            </SheetHeader>
            <form
              method="post"
              className="flex flex-1 flex-col gap-5 p-5"
              onSubmit={submit}
            >
              {edit.mode !== "add" && (
                <section aria-label="Affected workflows">
                  <h3 className="text-sm font-medium">Affected workflows</h3>
                  {usage.isFetching ? (
                    <p role="status">Checking references…</p>
                  ) : usage.error || !dependencies ? (
                    <p role="alert">
                      Usage unavailable. Workflows may lose access.
                    </p>
                  ) : (
                    <CredentialUsage items={dependencies} />
                  )}
                </section>
              )}
              {edit.mode === "add" && (
                <>
                  <div className="grid gap-2">
                    <Label htmlFor="name">Name</Label>
                    <Input
                      name="name"
                      id="name"
                      required
                      maxLength={80}
                      placeholder="Inventory service"
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="kind">Type</Label>
                    <Choice
                      id="kind"
                      name="kind"
                      value={kind}
                      onValueChange={(chosenValue) =>
                        setKind(chosenValue as typeof kind)
                      }
                    >
                      {Object.entries(kinds)
                        .filter(([key]) => key !== "googleOAuth")
                        .map(([value, label]) => (
                          <ChoiceOption value={value} key={value}>
                            {label}
                          </ChoiceOption>
                        ))}
                    </Choice>
                  </div>
                </>
              )}
              {edit.mode !== "revoke" && (
                <div className="grid gap-2">
                  {[
                    ...connectorKinds,
                    "redis",
                    "mongodb",
                    "mysql",
                    "postgres",
                  ].includes(edit.mode === "add" ? kind : edit.row.kind) ? (
                    <>
                      <Label htmlFor="target">Approved target ID</Label>
                      <Input
                        name="target"
                        id="target"
                        required
                        maxLength={63}
                        placeholder="reporting"
                      />
                      <Label htmlFor="secret">Password or access token</Label>
                    </>
                  ) : (
                    <Label htmlFor="secret">Secret</Label>
                  )}
                  <small className="text-muted-foreground">
                    {
                      {
                        rabbitmq:
                          "Use an approved RabbitMQ target and its AMQP password.",
                        kafka:
                          "Use an approved Kafka profile and its SASL password.",
                        s3: "Use the approved S3 profile and secret access key.",
                        discord:
                          "Use an approved Discord profile and bot token.",
                        notion:
                          "Use a Notion profile and an internal integration token.",
                        telegram: "Use a Telegram profile and BotFather token.",
                        redis:
                          "Use an approved external Redis target ID and ACL password.",
                        mongodb:
                          "Use an approved MongoDB target and its database password.",
                        mysql:
                          "Use an approved MySQL target and its database password.",
                        postgres:
                          "The server profile determines the database, user and TLS policy.",
                        googleOAuth: "Use Connect Google instead.",
                        githubPat:
                          "Prefer a fine-grained token scoped to the required repositories and operations.",
                        slackBot: "Use a Slack bot token beginning with xoxb-.",
                        webhook:
                          "Use a dedicated random secret of at least 32 characters.",
                        bearer: "Paste the token without its Bearer prefix.",
                        apiKey:
                          "Paste the key only. The approved endpoint sets its header.",
                      }[edit.mode === "add" ? kind : edit.row.kind]
                    }
                  </small>
                  <SecretInput
                    name="secret"
                    id="secret"
                    autoComplete="new-password"
                    required
                    minLength={
                      (edit.mode === "add" ? kind : edit.row.kind) === "webhook"
                        ? 32
                        : 1
                    }
                    maxLength={4096}
                    pattern="[!-~]+"
                    title="Use printable ASCII characters without spaces."
                  />
                </div>
              )}
              {edit.mode === "revoke" &&
                (usage.error || !dependencies || dependencies.length > 0) && (
                  <label className="text-sm">
                    <input type="checkbox" required />{" "}
                    {!usage.error && dependencies
                      ? `I understand that ${dependencies.length} workflow versions reference this credential.`
                      : "Dependency lookup unavailable. I understand workflows may lose access."}
                  </label>
                )}
              {error && (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              )}
              <SheetFooter className="flex-row justify-end border-t px-0 pb-0">
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={close}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={busy || (edit.mode !== "add" && usage.isFetching)}
                  variant={edit.mode === "revoke" ? "destructive" : "default"}
                >
                  {busy
                    ? "Saving…"
                    : edit.mode === "revoke" && edit.row.oauth
                      ? "Disconnect account"
                      : titles[edit.mode]}
                </Button>
              </SheetFooter>
            </form>
          </SheetContent>
        )}
      </Sheet>
    </>
  );
}
