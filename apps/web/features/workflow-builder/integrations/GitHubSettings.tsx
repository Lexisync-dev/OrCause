import {
  branchEvents,
  githubActions,
  githubEvents,
  githubOperations,
  githubWrites,
  validRepository,
} from "@workflow/node-definitions";
import { Choice, ChoiceOption, Label } from "@workflow/ui";
import Link from "next/link";
import { useCredentials } from "../../../lib/query/resources";
import { GitHubPicker } from "./GitHubPicker";

type Config = Record<string, string>;
export function GitHubSettings({
  config,
  trigger = false,
  change,
}: {
  trigger?: boolean;
  config: Config;
  change: (next: Config) => void;
}) {
  const vault = useCredentials();
  const accounts = vault.data?.enabled
    ? vault.data.credentials.filter(
        (c) => !c.revokedAt && c.kind === "githubPat",
      )
    : [];
  const account = accounts.find((c) => c.id === config.credentialId);
  const identity = `${account?.id}:${account?.revision}`;
  const { operation, repository } = config;
  const branchPicker = (key: string, label: string) => (
    <GitHubPicker
      key={`${identity}:${repository}:${key}`}
      bot={validRepository(repository) ? account?.id : undefined}
      repository={repository}
      value={config[key]}
      label={label}
      id={`setting-${key}`}
      select={(v) => change({ ...config, [key]: v })}
    />
  );
  return (
    <div className="grid min-w-0 gap-4">
      <div className="grid gap-2">
        <div className="flex justify-between items-center">
          <Label htmlFor="setting-credentialId">GitHub account</Label>
          <Link
            className="text-xs text-muted-foreground underline underline-offset-4"
            target="_blank"
            href="/credentials"
          >
            Credentials ↗
          </Link>
        </div>
        <Choice
          className="w-full"
          id="setting-credentialId"
          value={config.credentialId}
          onValueChange={(credentialId) =>
            change({
              ...config,
              credentialId,
              repository: "",
              branch: "",
              ...(!trigger && { base: "", number: "", page: "1" }),
            })
          }
        >
          <ChoiceOption value="">Choose a token</ChoiceOption>
          {!account && config.credentialId && (
            <ChoiceOption value={config.credentialId} disabled>
              Unavailable token
            </ChoiceOption>
          )}
          {accounts.map((c) => (
            <ChoiceOption value={c.id} key={c.id}>
              {c.name}
            </ChoiceOption>
          ))}
        </Choice>
        {!accounts.length && (
          <p role="status" className="text-xs text-muted-foreground">
            {vault.isPending
              ? "Loading credentials…"
              : vault.isError
                ? "Could not load credentials."
                : vault.data?.enabled
                  ? "Connect GitHub or add a personal access token."
                  : "Enable credential encryption first."}
          </p>
        )}
      </div>
      <GitHubPicker
        key={identity}
        bot={account?.id}
        label="Repository"
        id="setting-repository"
        value={repository}
        select={(v) =>
          change({
            ...config,
            repository: v,
            branch: "",
            ...(!trigger && { base: "", number: "", page: "1" }),
          })
        }
      />
      {trigger ? (
        <>
          <div className="grid gap-2">
            <Label htmlFor="setting-event">Event</Label>
            <Choice
              id="setting-event"
              className="w-full"
              value={config.event}
              onValueChange={(event) =>
                change({ ...config, event, action: "", branch: "" })
              }
            >
              {Object.entries(githubEvents).map(([key, label]) => (
                <ChoiceOption key={key} value={key}>
                  {label}
                </ChoiceOption>
              ))}
            </Choice>
          </div>
          {Object.hasOwn(githubActions, config.event) && (
            <div className="grid gap-2">
              <Label htmlFor="setting-action">Action</Label>
              <Choice
                id="setting-action"
                className="w-full"
                value={config.action}
                onValueChange={(action) => change({ ...config, action })}
              >
                <ChoiceOption value="">All actions</ChoiceOption>
                {githubActions[config.event].map((value) => (
                  <ChoiceOption key={value} value={value}>
                    {value.replaceAll("_", " ")}
                  </ChoiceOption>
                ))}
              </Choice>
            </div>
          )}
          {branchEvents.includes(config.event) &&
            branchPicker(
              "branch",
              config.event === "pull_request"
                ? "Target branch (optional)"
                : "Branch (optional)",
            )}
          <p className="text-xs text-muted-foreground">
            {config.event === "issue_updates"
              ? "Checks for changed issues every minute from activation. Requires issue read access. No public URL needed."
              : "Activation creates a repository webhook. You need permission to manage hooks."}
          </p>
        </>
      ) : (
        <>
          <div className="grid gap-2">
            <Label htmlFor="setting-operation">Operation</Label>
            <Choice
              id="setting-operation"
              className="w-full"
              value={operation}
              onValueChange={(next) =>
                change({
                  ...config,
                  operation: next,
                  page: "1",
                  valueMode: "fixed",
                  value: "",
                  title: "",
                  number: "",
                  branch: "",
                  base: "",
                })
              }
            >
              {Object.entries(githubOperations).map(([key, label]) => (
                <ChoiceOption key={key} value={key}>
                  {label}
                </ChoiceOption>
              ))}
            </Choice>
            <p className="text-xs text-muted-foreground">
              {githubWrites.includes(operation)
                ? "Creates real GitHub content on Run. Review the destination before publishing."
                : "Read only · Runs on a worker after publication."}
            </p>
          </div>
          {operation === "createPull" && (
            <>
              {branchPicker("branch", "Head branch")}
              {branchPicker("base", "Base branch")}
            </>
          )}
          {operation === "getBranch" && branchPicker("branch", "Branch")}
          {operation === "listCommits" &&
            branchPicker("branch", "Branch or SHA (optional)")}
          {operation === "getCommit" && branchPicker("branch", "Branch or SHA")}
        </>
      )}
    </div>
  );
}
