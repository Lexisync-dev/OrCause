import {
  type ConnectorKind,
  connectors,
  isConnector,
} from "@workflow/node-definitions";
import { Button } from "@workflow/ui";
import {
  testDatabaseCredential,
  testGitHubCredential,
  testGoogleCredential,
  testSlackCredential,
} from "../../lib/api/credentials";
import { useApiMutation } from "../../lib/query/useApi";
export function DatabaseTest({
  id,
  provider,
}: {
  id: string;
  provider: ConnectorKind | "postgres" | "mysql" | "mongodb" | "redis";
}) {
  const test = useApiMutation(testDatabaseCredential);
  return (
    <ConnectionResult
      pending={test.isPending}
      run={() => test.mutate([id, provider])}
      error={test.error?.message}
      label={
        test.data?.connected
          ? isConnector(provider)
            ? connectors[provider].name
            : provider === "redis"
              ? "Redis"
              : provider === "mongodb"
                ? "MongoDB"
                : provider === "mysql"
                  ? "MySQL"
                  : "PostgreSQL"
          : undefined
      }
    />
  );
}
export function GoogleTest({ id }: { id: string }) {
  const test = useApiMutation(testGoogleCredential);
  return (
    <ConnectionResult
      pending={test.isPending}
      run={() => test.mutate([id])}
      error={test.error?.message}
      label={test.data?.connected ? "Google" : undefined}
    />
  );
}
export function SlackTest({ id }: { id: string }) {
  const test = useApiMutation(testSlackCredential);
  return (
    <ConnectionResult
      pending={test.isPending}
      run={() => test.mutate([id])}
      error={test.error?.message}
      label={test.data?.workspaceId}
    />
  );
}
export function GitHubTest({ id }: { id: string }) {
  const test = useApiMutation(testGitHubCredential);
  return (
    <ConnectionResult
      pending={test.isPending}
      run={() => test.mutate([id])}
      error={test.error?.message}
      label={test.data?.login}
    />
  );
}
function ConnectionResult({
  pending,
  run,
  error,
  label,
}: {
  pending: boolean;
  run: () => void;
  error?: string;
  label?: string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <Button
        size="sm"
        type="button"
        variant="outline"
        disabled={pending}
        onClick={run}
      >
        {pending ? "Checking…" : "Test connection"}
      </Button>
      <span role="status">
        {error ?? (label ? `Connected · ${label}` : "")}
      </span>
    </div>
  );
}
