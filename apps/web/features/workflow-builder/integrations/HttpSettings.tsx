import { hasRequestBody, httpMethods } from "@workflow/node-definitions";
import { Choice, ChoiceOption, Label } from "@workflow/ui";
import Link from "next/link";
import { useCredentials, useHttpTargets } from "../../../lib/query/resources";
import s from "../builder.module.css";

type Settings = Record<string, string>;

export function HttpSettings({
  config,
  change,
}: {
  config: Settings;
  change: (config: Settings) => void;
}) {
  const policy = useHttpTargets();
  const vault = useCredentials();
  const targets = policy.data?.targets ?? [];
  const endpoints = targets.filter((t) => t.method === config.method);
  const urls = [...new Set(endpoints.map((t) => t.url))];
  const choices = endpoints.filter((t) => t.url === config.url);
  const anonymous = choices.some((t) => !t.kind);
  const available = vault.data?.enabled
    ? vault.data.credentials.filter(
        (c) =>
          !c.revokedAt &&
          choices.some((t) => t.credentialId === c.id && t.kind === c.kind),
      )
    : [];
  const selected = choices.find((t) => t.credentialId === config.credentialId);
  function status() {
    if (policy.isError || vault.isError) return "Could not load HTTP settings.";
    if (policy.isPending || vault.isPending) return "Loading HTTP settings…";
    if (!targets.length)
      return "No endpoints configured. Set WORKFLOW_HTTP_TARGETS on the API and worker.";
    if (!urls.length) return "No approved endpoints for this method.";
    if (!config.url) return null;
    if (!choices.length) return "Select an approved endpoint.";
    if (
      !selected ||
      (selected.kind && !available.some((c) => c.id === config.credentialId))
    )
      return "Choose an active credential approved for this endpoint.";
    return selected.response === "json"
      ? "Returns status and JSON body."
      : "Returns status only.";
  }
  return (
    <>
      <div className={s.field}>
        <Label htmlFor="setting-method">Method</Label>
        <Choice
          id="setting-method"
          value={config.method}
          onValueChange={(chosenValue) => {
            const method = chosenValue;
            change({
              ...config,
              method,
              url: "",
              credentialId: "",
              ...(!hasRequestBody(method)
                ? { valueMode: "fixed", value: "" }
                : !hasRequestBody(config.method)
                  ? { value: "{}", valueMode: "fixed" }
                  : {}),
            });
          }}
        >
          {Object.keys(httpMethods).map((method) => (
            <ChoiceOption key={method} value={method}>
              {method}
            </ChoiceOption>
          ))}
        </Choice>
      </div>
      <div className={s.field}>
        <Label htmlFor="setting-url">Endpoint</Label>
        <Choice
          id="setting-url"
          className="w-full"
          value={config.url}
          onValueChange={(chosenValue) =>
            change({ ...config, url: chosenValue, credentialId: "" })
          }
        >
          <ChoiceOption value="">Choose endpoint</ChoiceOption>
          {config.url && !urls.includes(config.url) && (
            <ChoiceOption disabled value={config.url}>
              Unavailable endpoint
            </ChoiceOption>
          )}
          {urls.map((url) => (
            <ChoiceOption key={url} value={url}>
              {url}
            </ChoiceOption>
          ))}
        </Choice>
        {config.url && <small className="break-all">{config.url}</small>}
      </div>
      <div className={s.field}>
        <Label htmlFor="setting-credentialId">Credential</Label>
        <Choice
          id="setting-credentialId"
          className="w-full"
          disabled={!choices.length}
          value={config.credentialId}
          onValueChange={(chosenValue) =>
            change({ ...config, credentialId: chosenValue })
          }
        >
          <ChoiceOption value="">
            {anonymous ? "None" : "Choose credential"}
          </ChoiceOption>
          {config.credentialId &&
            !available.some((c) => c.id === config.credentialId) && (
              <ChoiceOption disabled value={config.credentialId}>
                Unavailable credential
              </ChoiceOption>
            )}
          {available.map((c) => (
            <ChoiceOption key={c.id} value={c.id}>
              {c.name} · {c.kind === "bearer" ? "Bearer" : "API key"}
            </ChoiceOption>
          ))}
        </Choice>
        <Link
          href="/credentials"
          target="_blank"
          rel="noopener"
          className="text-xs underline"
        >
          Manage credentials
        </Link>
      </div>
      <p role="status" className={s.hint}>
        {status()}
      </p>
    </>
  );
}
