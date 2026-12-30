import { Button } from "@workflow/ui";
import { testSlackCredential } from "../../lib/api/credentials";
import { useApiMutation } from "../../lib/query/useApi";
export function SlackTest({ id }: { id: string }) {
  const test = useApiMutation(testSlackCredential);
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <Button
        size="sm"
        type="button"
        variant="outline"
        disabled={test.isPending}
        onClick={() => test.mutate([id])}
      >
        {test.isPending ? "Checking…" : "Test connection"}
      </Button>
      <span role="status">
        {test.error?.message ??
          (test.data ? `Connected · ${test.data.workspaceId}` : "")}
      </span>
    </div>
  );
}
