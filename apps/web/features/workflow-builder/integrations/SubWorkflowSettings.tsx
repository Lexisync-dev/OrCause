import { Choice, ChoiceOption, Label } from "@workflow/ui";
import { listSubWorkflows } from "../../../lib/api/actions";
import { workflowKeys } from "../../../lib/query/keys";
import { useApiQuery } from "../../../lib/query/useApi";
import s from "../builder.module.css";

export function SubWorkflowSettings({
  workflowId,
  value,
  change,
}: {
  workflowId?: string;
  value: string;
  change: (id: string) => void;
}) {
  const query = useApiQuery(workflowKeys.subWorkflows, listSubWorkflows, {
    gcTime: 0,
  });
  const versions = query.data?.filter((v) => v.workflowId !== workflowId) ?? [];
  return (
    <div className={s.field}>
      <Label htmlFor="child-version">Published version</Label>
      <Choice
        id="child-version"
        className="w-full"
        value={value}
        onValueChange={change}
      >
        <ChoiceOption value="">
          {query.isPending ? "Loading versions…" : "Choose a workflow version"}
        </ChoiceOption>
        {value && !versions.some((v) => v.versionId === value) && (
          <ChoiceOption value={value}>
            {query.isPending
              ? "Loading…"
              : `Unavailable · ${value.slice(0, 8)}`}
          </ChoiceOption>
        )}
        {versions.map((v) => (
          <ChoiceOption key={v.versionId} value={v.versionId}>
            {v.name} · v{v.versionNo} · {v.versionId.slice(0, 8)}
          </ChoiceOption>
        ))}
      </Choice>
      {query.error && <p role="alert">{query.error.message}</p>}
      {query.data && !versions.length && (
        <p className={s.hint}>
          Publish another workflow with a Manual trigger first.
        </p>
      )}
    </div>
  );
}
