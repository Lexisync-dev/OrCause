import {
  object,
  type RedisOperation,
  redisExamples,
  redisOperations,
} from "@workflow/node-definitions";
import { Button, Choice, ChoiceOption, Label } from "@workflow/ui";
import Link from "next/link";
import { redisCatalog } from "../../../lib/api/credentials";
import { useCredentials } from "../../../lib/query/resources";
import { useApiMutation } from "../../../lib/query/useApi";
import { useBuilderStore } from "../stores/useBuilderStore";

export function RedisSettings({
  id,
  config,
  change,
}: {
  id: string;
  config: Record<string, string>;
  change: (config: Record<string, string>) => void;
}) {
  const { credentialId, operation, value, valueMode } = config;
  const vault = useCredentials();
  const choices =
    vault.data?.credentials.filter((c) => !c.revokedAt && c.kind === "redis") ??
    [];
  const active = choices.find((c) => c.id === credentialId);
  const history = useBuilderStore((s) => s.preview.history);
  const output = history?.outputs.get(id);
  const example = (op: string) =>
    JSON.stringify(redisExamples[op as RedisOperation]);
  let key: string | undefined;
  if (valueMode === "fixed") {
    try {
      const args = JSON.parse(value);
      if (typeof args?.key === "string") key = args.key;
    } catch {
      /* Incomplete edits are validated by the form. */
    }
  }
  return (
    <div className="grid min-w-0 gap-3">
      <div className="flex items-center justify-between">
        <Label htmlFor="setting-credentialId">Connection</Label>
        <Link href="/credentials" target="_blank" className="text-xs underline">
          Manage ↗
        </Link>
      </div>
      <Choice
        id="setting-credentialId"
        value={credentialId}
        onValueChange={(credentialId) => change({ ...config, credentialId })}
      >
        <ChoiceOption value="">Choose Redis</ChoiceOption>
        {credentialId && !active && (
          <ChoiceOption disabled value={credentialId}>
            Unavailable connection
          </ChoiceOption>
        )}
        {choices.map((c) => (
          <ChoiceOption value={c.id} key={c.id}>
            {c.name}
          </ChoiceOption>
        ))}
      </Choice>
      {vault.error && <small role="alert">Could not load connections.</small>}
      <Label htmlFor="setting-operation">Operation</Label>
      <Choice
        id="setting-operation"
        value={operation}
        onValueChange={(next) =>
          change({
            ...config,
            operation: next,
            ...(valueMode === "fixed" && value === example(operation)
              ? { value: example(next) }
              : {}),
          })
        }
      >
        {Object.entries(redisOperations).map(([k, label]) => (
          <ChoiceOption key={k} value={k}>
            {label}
          </ChoiceOption>
        ))}
      </Choice>
      <div className="grid gap-1 text-xs text-muted-foreground">
        <span>Example arguments</span>
        <code className="break-all">{example(operation)}</code>
        {valueMode === "fixed" && value !== example(operation) && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => change({ ...config, value: example(operation) })}
          >
            Replace with example
          </Button>
        )}
      </div>
      {active && (
        <Inspect
          key={JSON.stringify([credentialId, active.revision, key])}
          id={credentialId}
          name={key}
        />
      )}
      {object(output) && (
        <details className="min-w-0 text-xs">
          <summary>Recorded result · {history?.label}</summary>
          <pre className="max-h-48 overflow-auto">
            {JSON.stringify(output, null, 2)}
          </pre>
        </details>
      )}
    </div>
  );
}
function Inspect({ id, name }: { id: string; name?: string }) {
  const query = useApiMutation(redisCatalog);
  const info = query.data;
  return (
    <div className="grid gap-1 text-xs">
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={query.isPending}
        onClick={() => query.mutate([id, name ? { key: name } : {}])}
      >
        {name ? "Inspect key" : "Check permissions"}
      </Button>
      {query.error && <span role="alert">{query.error.message}</span>}
      {info && (
        <div role="status">
          {info.type && (
            <div>
              {info.type === "none" ? "Key not found" : info.type}{" "}
              {info.ttl === -1
                ? "· No expiry"
                : info.ttl !== undefined && info.ttl >= 0
                  ? `· ${info.ttl}s left`
                  : ""}
            </div>
          )}
          Profile ·{" "}
          {[
            "Read",
            info.allowWrites && "Write",
            info.allowScan && "Scan",
            info.allowPublish && "Publish",
          ]
            .filter(Boolean)
            .join(" · ")}
        </div>
      )}
    </div>
  );
}
