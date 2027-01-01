import { type ConnectorKind, connectors } from "@workflow/node-definitions";
import { Button, Choice, ChoiceOption, Label } from "@workflow/ui";
import { useBuilderStore } from "../stores/useBuilderStore";
import { SourceConnection } from "./SourceConnection";
export function ConnectorSettings({
  id,
  kind,
  config,
  change,
}: {
  id: string;
  kind: ConnectorKind;
  config: Record<string, string>;
  change: (config: Record<string, string>) => void;
}) {
  const spec = connectors[kind];
  const { operation, value, valueMode } = config;
  const example = (op: string) =>
    JSON.stringify(spec.operations[op]?.example ?? {}, null, 2);
  const output = useBuilderStore((s) => s.preview.history?.outputs.get(id));
  return (
    <div className="grid min-w-0 gap-3">
      <SourceConnection
        provider={kind}
        id={config.credentialId}
        onChange={(credentialId) => change({ ...config, credentialId })}
      />
      <Label htmlFor="setting-operation">Operation</Label>
      <Choice
        id="setting-operation"
        value={operation}
        onValueChange={(op) =>
          change({
            ...config,
            operation: op,
            ...(valueMode === "fixed" &&
            [
              example(operation),
              JSON.stringify(spec.operations[operation]?.example),
            ].includes(value)
              ? { value: example(op) }
              : {}),
          })
        }
      >
        {Object.entries(spec.operations).map(([k, v]) => (
          <ChoiceOption key={k} value={k}>
            {v.label}
          </ChoiceOption>
        ))}
      </Choice>
      <details className="min-w-0 text-xs">
        <summary>Example arguments</summary>
        <pre className="my-2 overflow-auto rounded bg-muted p-2">
          {example(operation)}
        </pre>
        {valueMode === "fixed" && (
          <Button
            size="sm"
            type="button"
            variant="outline"
            onClick={() => change({ ...config, value: example(operation) })}
          >
            Replace with example
          </Button>
        )}
      </details>
      {output != null && (
        <details className="min-w-0 text-xs">
          <summary>Recorded result</summary>
          <pre className="max-h-48 overflow-auto">
            {JSON.stringify(output, null, 2)}
          </pre>
        </details>
      )}
    </div>
  );
}
