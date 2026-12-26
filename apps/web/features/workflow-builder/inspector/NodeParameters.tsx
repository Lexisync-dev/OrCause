import { definitions, type NodeProperty } from "@workflow/node-definitions";
import { NodeForm } from "@workflow/node-forms";
import { ExpressionField } from "../expressions/ExpressionField";
import { WebhookCredential } from "../integrations/WebhookPanel";
import type { Draft, Tile } from "../model/graph";
import { AggregateSettings } from "./AggregateSettings";
import { DuplicatePreview } from "./DuplicatePreview";
import { FilterRules } from "./FilterRules";
import { LoopSettings } from "./LoopSettings";
import { ResponseHeaders } from "./ResponseHeaders";
import { SortRules } from "./SortRules";
import { SwitchRules } from "./SwitchRules";

export function NodeParameters({
  node,
  graph,
  change,
}: {
  node: Tile;
  graph: Pick<Draft, "nodes" | "edges">;
  change: (config: Record<string, string>) => void;
}) {
  const { kind, config } = node.data;
  const properties = definitions[kind].properties.filter(
    (property: NodeProperty) => {
      // These composite editors own the other properties as well.
      if (kind === "httpRequest") return !!property.when;
      if (kind === "aggregate") return property.collection === "metrics";
      return true;
    },
  );
  const context = { node, graph };
  return (
    <NodeForm
      properties={properties}
      idPrefix="setting"
      config={config}
      onChange={change}
      slots={{
        expression: ({ value, change }) => (
          <ExpressionField
            nodeId={node.id}
            graph={graph}
            value={value}
            change={change}
          />
        ),
        webhookCredential: ({ value, change }) => (
          <WebhookCredential value={value} change={change} />
        ),
        headers: ({ id, value, property, change }) => (
          <ResponseHeaders
            id={id}
            label={property.label}
            value={value}
            change={change}
          />
        ),
        collections: {
          steps: ({ change }) => <LoopSettings {...context} change={change} />,
          metrics: () => <AggregateSettings {...context} change={change} />,
          duplicates: ({ change }) => (
            <DuplicatePreview {...context} change={change} />
          ),
          sort: ({ change }) => <SortRules {...context} change={change} />,
          filter: ({ change }) => <FilterRules {...context} change={change} />,
          switch: ({ change }) => <SwitchRules {...context} change={change} />,
        },
      }}
    />
  );
}
