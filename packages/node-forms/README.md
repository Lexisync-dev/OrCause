# @workflow/node-forms

Use `NodeForm` for a controlled set of node properties. It renders the browser-safe [node catalog](../node-definitions/src/core/node-property.ts) with [shared controls](../ui/src/components/ui). The host supplies the current configuration and receives a new string map on each change.

```tsx
import { definitions } from "@workflow/node-definitions";
import { NodeForm } from "@workflow/node-forms";

<NodeForm
  properties={definitions.wait.properties}
  config={config}
  onChange={setConfig}
/>;
```

## Adding a property

1. Define a stable key, label, default and runtime validation in the node definition. Use `when` for visibility. Hidden fields retain their values. Visibility never relaxes server validation.
2. Use options for a choice, `control` for a specialized input and `help` for short guidance. The timestamp picker displays UTC. The text input preserves an explicit offset until the user changes it.
3. Provide graph-aware editors through the [builder adapter](../../apps/web/features/workflow-builder/inspector/NodeParameters.tsx). Each slot receives the property, control ID, current value and a single-field change handler. Credential controls handle references only. Missing collection, header and credential slots show an unavailable message.
4. Omit `idPrefix` to generate unique field IDs, or give each mounted form a distinct prefix if external controls target a stable field ID.

Run `bun run --cwd packages/node-forms test` and `bun run --cwd apps/web test` from the repository root. Verify the compact inspector and expanded editor against the same configuration.
