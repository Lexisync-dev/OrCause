import type {
  PlaygroundVersion,
  ProviderSelection,
  WebhookAction,
} from "@workflow/contracts";
import {
  type GooglePoller,
  googlePollers,
  isGooglePoller,
  type sourceTriggers,
} from "@workflow/node-definitions";
import {
  Button,
  Choice,
  ChoiceOption,
  Input,
  Label,
  toast,
} from "@workflow/ui";
import { Copy, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useId, useState } from "react";
import { changeWebhook, webhookStatus } from "../../../lib/api/actions";
import { useCredentials } from "../../../lib/query/resources";
import { useApiMutation, useApiQuery } from "../../../lib/query/useApi";
import s from "../builder.module.css";
import { GithubTriggerPanel } from "./GithubTriggerPanel";
import { ProviderSubscription } from "./ProviderSubscription";

export function WebhookCredential({
  value,
  change,
}: {
  value: string;
  change: (id: string) => void;
}) {
  const vault = useCredentials({
    refetchOnWindowFocus: true,
  });
  const options =
    vault.data?.credentials.filter(
      (c) => c.kind === "webhook" && !c.revokedAt,
    ) ?? [];
  return (
    <div className={s.field}>
      <Label htmlFor="hook-secret">Webhook secret</Label>
      <Choice
        id="hook-secret"
        value={value}
        onValueChange={(chosenValue) => change(chosenValue)}
      >
        <ChoiceOption value="">Choose credential</ChoiceOption>
        {value && !options.some((c) => c.id === value) && (
          <ChoiceOption value={value} disabled>
            Unavailable credential
          </ChoiceOption>
        )}
        {options.map((c) => (
          <ChoiceOption key={c.id} value={c.id}>
            {c.name}
          </ChoiceOption>
        ))}
      </Choice>
      {vault.error && <span role="alert">{vault.error.message}</span>}
      {vault.data && !vault.data.enabled && (
        <span>Credential storage is disabled.</span>
      )}
      <Link
        className="text-xs underline"
        href="/credentials"
        target="_blank"
        rel="noopener"
      >
        Manage webhook secrets
      </Link>
    </div>
  );
}

export function Endpoint({ label, url }: { label: string; url: string }) {
  const id = useId();
  return (
    <div className={s.field}>
      <Label htmlFor={id}>{label} URL</Label>
      <div className="flex min-w-0 items-center gap-1">
        <Input
          id={id}
          readOnly
          className="min-w-0 font-mono text-xs"
          value={url}
          onFocus={(e) => e.target.select()}
        />
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={`Copy ${label} URL`}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url);
              toast.success("URL copied");
            } catch {
              toast.error("Select and copy the URL manually.");
            }
          }}
        >
          <Copy />
        </Button>
      </div>
    </div>
  );
}

export function WebhookPanel({
  version,
  saved,
  webhook,
  github,
  source,
  mongodb,
  mysql,
  postgres,
  google,
  notion,
  slack,
  onUseSample,
}: {
  version: PlaygroundVersion;
  saved: boolean;
  webhook: boolean;
  source?: (typeof sourceTriggers)[keyof typeof sourceTriggers];
  mongodb?: Record<string, string>;
  mysql?: Record<string, string>;
  postgres?: Record<string, string>;
  github?: Record<string, string>;
  google?: GooglePoller;
  notion?: boolean;
  slack?: boolean;
  onUseSample?: (sample: string) => void;
}) {
  const database =
    mongodb ??
    mysql ??
    postgres ??
    (source ? { interval: "", start: "" } : undefined);
  const [selection, setSelection] = useState<ProviderSelection>();
  const key = ["webhook", version.id, version.revision];
  const query = useApiQuery(key, () => webhookStatus(version.id), {
    gcTime: 0,
    refetchOnWindowFocus: true,
    refetchInterval: (q) =>
      q.state.data?.subscription?.mode === "stream" ||
      q.state.data?.githubCleanup ||
      q.state.data?.github?.state === "registering"
        ? 3000
        : q.state.data?.testUrl
          ? q.state.data.sample
            ? 5000
            : 1500
          : q.state.data?.subscription
            ? 15000
            : false,
  });
  const mutation = useApiMutation(changeWebhook, [key]);
  const state = query.data;
  const provider = state?.subscription?.provider;
  const googleActive =
    provider && isGooglePoller(provider) ? provider : undefined;
  const poller = googleActive ?? google;
  const signed = slack || notion;
  const isNotion =
    state?.subscription?.provider === "notion" ||
    (!state?.activeVersionId && notion);
  const service = isNotion ? "Notion" : "Slack";
  const endpoint = isNotion ? state?.notionEventsUrl : state?.slackEventsUrl;
  const bound = isNotion ? state?.notionBound : state?.slackBound;
  if (!state && !query.error)
    return webhook || github || google || signed || database ? (
      <p role="status">Loading trigger settings…</p>
    ) : null;
  if (
    !database &&
    !webhook &&
    !poller &&
    !signed &&
    !github &&
    !state?.githubCleanup &&
    !state?.activeVersionId &&
    !state?.testUrl
  )
    return null;
  const integration = state?.activeVersionId ? state.subscription : selection;
  const stream = state?.subscription?.mode === "stream";
  const paused = stream && !state?.subscription?.nextAt;
  const databaseActive =
    stream ||
    state?.subscription?.provider === "postgres" ||
    state?.subscription?.provider === "mysql";
  const githubActive = state?.subscription?.provider === "github";
  const signedActive =
    state?.subscription?.provider === "notion" ||
    state?.subscription?.provider === "slack";
  const locked = mutation.isPending || !state;
  function change(action: WebhookAction["action"]) {
    if (!state) return;
    mutation.mutate(
      [
        version.id,
        {
          action,
          source: action === "activate" ? source?.provider : undefined,
          mongodb: mongodb && action === "activate" ? true : undefined,
          mysql: mysql && action === "activate" ? true : undefined,
          postgres: postgres && action === "activate" ? true : undefined,
          google: action === "activate" ? google : undefined,
          notion: notion && action === "activate" ? true : undefined,
          slack: slack && action === "activate" ? true : undefined,
          github: github && action === "activate" ? true : undefined,
          integration:
            action === "activate" &&
            !database &&
            !github &&
            !poller &&
            !signed &&
            integration
              ? { provider: integration.provider, event: integration.event }
              : undefined,
          revision: version.revision,
          activeVersionId: state.activeVersionId,
        },
      ],
      { onError: () => void query.refetch() },
    );
  }
  return (
    <>
      <div className="flex items-center justify-between">
        <strong className="text-sm">
          {state?.activeVersionNo
            ? `${state.github ? "Pinned" : "Active"} · v${state.activeVersionNo}`
            : "Inactive"}
        </strong>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={
            source || mongodb || stream
              ? "Refresh stream status"
              : database
                ? "Refresh polling status"
                : "Refresh webhook"
          }
          onClick={() => void query.refetch()}
        >
          <RefreshCw />
        </Button>
      </div>
      {(query.error || mutation.error) && (
        <p role="alert" className="text-sm text-destructive">
          {query.error?.message ?? mutation.error?.message}
        </p>
      )}
      {state && (database || databaseActive) && (
        <div className="grid gap-2 text-xs">
          {databaseActive && state.subscription ? (
            <>
              <strong>
                {stream
                  ? paused
                    ? "Stream paused"
                    : state.subscription.failures
                      ? "Stream delayed"
                      : "Stream active"
                  : state.subscription.failures
                    ? "Polling delayed"
                    : state.subscription.lastCheckedAt
                      ? "Polling active"
                      : "Waiting for first poll"}
              </strong>
              {state.subscription.failures > 0 && (
                <p role="alert">
                  {paused
                    ? "Checkpoint unavailable. Reconcile missed changes before deactivating and starting a new stream."
                    : stream
                      ? "Check source availability, permissions and event size."
                      : "Check the connection, table access and cursor columns."}{" "}
                  Failed checks · {state.subscription.failures}
                </p>
              )}
              {[
                ["Last check", state.subscription.lastCheckedAt],
                ["Last event", state.subscription.lastReceivedAt],
                ["Next check", state.subscription.nextAt],
              ].map(([label, date]) => (
                <div key={label} className="flex justify-between gap-2">
                  <span className="text-muted-foreground">{label}</span>
                  {date ? new Date(date).toLocaleString() : "—"}
                </div>
              ))}
            </>
          ) : null}
          {state.activeVersionId &&
            state.activeVersionId !== version.versionId && (
              <p>Deactivate the pinned version before changing sources.</p>
            )}
          {database && !state.activeVersionId && (
            <>
              <p>
                {source ? (
                  source.hint
                ) : mongodb ? (
                  "Only changes after activation are captured. Deactivating discards the checkpoint."
                ) : (
                  <>
                    Every {database.interval}s ·{" "}
                    {database.start === "existing"
                      ? "Existing rows will start runs."
                      : "The first poll skips existing rows."}
                  </>
                )}
              </p>
              <Button
                disabled={locked || !saved || !version.published}
                onClick={() => change("activate")}
              >
                Activate{" "}
                {source
                  ? source.name
                  : mongodb
                    ? "MongoDB"
                    : mysql
                      ? "MySQL"
                      : "PostgreSQL"}{" "}
                v{version.versionNo}
              </Button>
            </>
          )}
        </div>
      )}
      {state &&
        (github || githubActive || state.github || !!state.githubCleanup) && (
          <GithubTriggerPanel
            config={github}
            status={state}
            activate={() => change("activate")}
            disabled={locked || !saved || !version.published}
            version={version.versionNo}
          />
        )}
      {state && poller && (
        <div className="grid gap-2 text-xs">
          {googleActive && (
            <p role="status">
              {state.subscription?.failures
                ? "Poll failed. Check account permissions and reconnect or reactivate if the checkpoint expired."
                : state.subscription?.lastCheckedAt
                  ? "Last checked " +
                    new Date(state.subscription.lastCheckedAt).toLocaleString()
                  : "Waiting for the first poll"}
            </p>
          )}
          {!state.activeVersionId && (
            <Button
              disabled={locked || !saved || !version.published}
              onClick={() => change("activate")}
            >
              Activate {googlePollers[poller].label} v{version.versionNo}
            </Button>
          )}
        </div>
      )}
      {state && (signed || signedActive) && (
        <div className="grid gap-3 text-xs">
          {endpoint ? (
            <Endpoint label={service + " Events"} url={endpoint} />
          ) : (
            <p className={s.hint}>
              Configure {service} Events with the installation IDs, verification
              secret and public HTTPS webhook address on the API.
            </p>
          )}
          {signedActive && !bound && (
            <p role="alert">
              {service} installation changed. Deactivate and reconnect this
              trigger.
            </p>
          )}
          {signedActive && bound && (
            <p role="status">
              {state.subscription?.lastReceivedAt
                ? `Last event ${new Date(state.subscription.lastReceivedAt).toLocaleString()}`
                : `Waiting for a matching ${service} event`}
            </p>
          )}
          {signed && !state.activeVersionId && (
            <Button
              disabled={locked || !saved || !version.published || !endpoint}
              onClick={() => change("activate")}
            >
              Activate {service} v{version.versionNo}
            </Button>
          )}
          {signed &&
            state.activeVersionId &&
            state.activeVersionId !== version.versionId && (
              <p>Deactivate the pinned version to switch subscriptions.</p>
            )}
        </div>
      )}
      {state &&
        !poller &&
        !signed &&
        !database &&
        !databaseActive &&
        !signedActive &&
        !githubActive &&
        !github &&
        !state.github &&
        (webhook || state.subscription) && (
          <ProviderSubscription
            status={state}
            value={integration}
            disabled={locked}
            change={setSelection}
            onUseSample={onUseSample}
          />
        )}
      {!poller &&
        !signed &&
        !github &&
        state?.liveUrl &&
        (!integration || state.subscription) && (
          <Endpoint label="Production" url={state.liveUrl} />
        )}
      {state?.activeVersionId && (
        <Button
          variant="outline"
          disabled={locked}
          onClick={() => change("deactivate")}
        >
          Deactivate v{state.activeVersionNo}
        </Button>
      )}
      {webhook &&
        !database &&
        !databaseActive &&
        !signedActive &&
        !githubActive &&
        !state?.github &&
        state?.activeVersionId !== version.versionId && (
          <Button
            disabled={locked || !saved || !version.published}
            onClick={() => change("activate")}
          >
            Activate v{version.versionNo}
          </Button>
        )}
      {webhook && (!saved || !version.published) && (
        <p className={s.hint}>
          Save to test. Publish before activating. An earlier active version
          keeps receiving events.
        </p>
      )}
      {webhook && (
        <h4>{integration ? "Standard webhook test" : "Test event"}</h4>
      )}
      {webhook && integration && (
        <p className={s.hint}>
          This listener tests the standard webhook secret only. It does not
          verify provider signatures.
        </p>
      )}
      {state?.testUrl && <Endpoint label="Test" url={state.testUrl} />}
      {state?.sample ? (
        <div className="grid min-w-0 gap-2">
          <p role="status">Event captured · No run started</p>
          <pre className="max-h-52 overflow-auto rounded-lg bg-muted p-3 text-xs">
            {JSON.stringify(state.sample, null, 2)}
          </pre>
          {onUseSample && (
            <Button
              variant="outline"
              onClick={() => onUseSample(JSON.stringify(state.sample, null, 2))}
            >
              Use for previews
            </Button>
          )}
        </div>
      ) : state?.testUrl && state.expiresAt ? (
        <p role="status" className={s.hint}>
          Listening for one event until{" "}
          {new Date(state.expiresAt).toLocaleTimeString()}. This will not run
          the workflow.
        </p>
      ) : null}
      {webhook && !state?.testUrl && (
        <Button
          variant="outline"
          disabled={!saved || locked}
          onClick={() => change("listen")}
        >
          Listen for test event
        </Button>
      )}
      {state?.testUrl && (
        <Button
          variant="outline"
          disabled={locked}
          onClick={() => change("stop")}
        >
          {state.sample ? "Clear sample" : "Stop listening"}
        </Button>
      )}
    </>
  );
}
