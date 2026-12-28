import { Button, Choice, ChoiceOption, Switch, Textarea } from "@workflow/ui";
import { CircleAlert, RotateCcw } from "lucide-react";
import { useId } from "react";
import { useBuilderStore } from "../stores/useBuilderStore";
import {
  type PreviewState,
  previewExpression,
  type previewSource,
} from "./expression-preview";
import s from "./expression-preview.module.css";

export function ExpressionPreview({
  nodeId,
  data,
  ancestors,
  value,
}: {
  nodeId: string;
  data: ReturnType<typeof previewSource>;
  ancestors: string[];
  value: string;
}) {
  const state = useBuilderStore((s) => s.preview);
  const { clearPreview } = useBuilderStore((s) => s.actions);
  const { snapshot, source, override } = data;
  const preview = previewExpression(value, nodeId, ancestors, source, override);
  return (
    <section className={s.panel} aria-label="Expression preview">
      <div className={s.line}>
        <strong>Live preview</strong>
        <PreviewSourceSelect />
        {(state.test ||
          state.path ||
          state.history ||
          state.pinned ||
          state.sample !== undefined) && (
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            title="Clear preview data"
            aria-label="Clear preview data"
            onClick={clearPreview}
          >
            <RotateCcw />
          </Button>
        )}
      </div>
      <div role="status" aria-live="polite" className={s.result}>
        {preview.error ? (
          <p className={s.error}>
            <CircleAlert size={14} />
            {preview.error}
          </p>
        ) : (
          <>
            <pre>{preview.text}</pre>
            {preview.type && <span className={s.type}>{preview.type}</span>}
          </>
        )}
        {preview.truncated && <small>Showing the first 4,096 characters</small>}
      </div>
      <PreviewInput nodeId={nodeId} data={data} />
      <details className={s.help}>
        <summary>Preview tips</summary>
        <small>
          Type . or press Ctrl+Space in the expression to find fields.
        </small>
        <small>
          {snapshot
            ? "Use a field path such as {{ $json.total }}."
            : "Use Test or choose “Use for previews” in History to read upstream outputs."}
        </small>
      </details>
    </section>
  );
}

export function PreviewSourceSelect() {
  const state = useBuilderStore((s) => s.preview);
  const setPreview = useBuilderStore((s) => s.actions.setPreview);
  return (
    <Choice
      aria-label="Preview source"
      value={state.source}
      onValueChange={(chosenValue) =>
        setPreview({ source: chosenValue as PreviewState["source"] })
      }
    >
      <ChoiceOption value="sample">Sample input</ChoiceOption>
      {state.path && (
        <ChoiceOption value="path">{state.path.label}</ChoiceOption>
      )}
      {state.pinned && <ChoiceOption value="pinned">Pinned data</ChoiceOption>}
      {state.test && (
        <ChoiceOption value="test">{state.test.label}</ChoiceOption>
      )}
      {state.history && (
        <ChoiceOption value="history">{state.history.label}</ChoiceOption>
      )}
    </Choice>
  );
}

export function PreviewInput({
  nodeId,
  data,
}: {
  nodeId: string;
  data: ReturnType<typeof previewSource>;
}) {
  const state = useBuilderStore((s) => s.preview);
  const setPreview = useBuilderStore((s) => s.actions.setPreview);
  const toggleId = useId();
  const { sample, snapshot } = data;
  return (
    <>
      {" "}
      {snapshot && (
        <div className={s.line}>
          <Switch
            id={toggleId}
            size="sm"
            checked={!!state.overrideInput}
            onCheckedChange={(overrideInput) => setPreview({ overrideInput })}
          />
          <label htmlFor={toggleId}>
            Use sample for <code>$json</code>
          </label>
        </div>
      )}
      {snapshot && !state.overrideInput ? (
        <details key="recorded">
          <summary>Recorded input</summary>
          <pre>
            {JSON.stringify(snapshot.inputs.get(nodeId), null, 2)?.slice(
              0,
              4096,
            ) ?? "No recorded input"}
          </pre>
          <small>
            Snapshot from {snapshot.label}. Later edits do not update this
            input.
          </small>
        </details>
      ) : (
        <details key="sample">
          <summary>Edit sample JSON</summary>
          <Textarea
            aria-label="Sample input JSON"
            spellCheck={false}
            className="font-mono min-h-28 max-h-60"
            value={sample}
            maxLength={65536}
            onChange={(event) => setPreview({ sample: event.target.value })}
          />
          <small>
            Edits stay in this tab and apply to all expression previews.{" "}
            {snapshot
              ? "Node outputs and execution ID still come from the selected snapshot."
              : "Starts with trigger JSON. The sample execution ID is “sample”."}
          </small>
        </details>
      )}
    </>
  );
}
