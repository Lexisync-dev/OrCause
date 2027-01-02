import {
  definitions,
  hasRequestBody,
  isConnector,
  isSourceKind,
  type NodeProperty,
  ports,
  sourceTriggers,
  supportsMapping,
} from "@workflow/node-definitions";
import { NodeForm } from "@workflow/node-forms";
import dynamic from "next/dynamic";
import { ExpressionField } from "../expressions/ExpressionField";
import { ConnectorSettings } from "../integrations/ConnectorSettings";
import { DatabaseSettings } from "../integrations/DatabaseSettings";
import { MongodbSettings } from "../integrations/MongodbSettings";
import { RedisSettings } from "../integrations/RedisSettings";
import { SourceConnection } from "../integrations/SourceConnection";
import { WebhookCredential } from "../integrations/WebhookPanel";
import type { Draft, Tile } from "../model/graph";
import { AggregateSettings } from "./AggregateSettings";
import { DuplicatePreview } from "./DuplicatePreview";
import { FilterRules } from "./FilterRules";
import { LoopSettings } from "./LoopSettings";
import { MappingField } from "./MappingField";
import { ResponseHeaders } from "./ResponseHeaders";
import { SortRules } from "./SortRules";
import { SwitchRules } from "./SwitchRules";

const CodeEditor = dynamic(() => import("./CodeEditor"), {
  ssr: false,
  loading: () => (
    <div role="status" className="min-h-40 p-3 text-xs text-muted-foreground">
      Loading editor…
    </div>
  ),
});
export function NodeParameters({
  node,
  baseline,
  graph,
  onUseSample,
  change,
}: {
  baseline?: Record<string, string>;
  node: Tile;
  graph: Pick<Draft, "nodes" | "edges">;
  onUseSample?: (sample: string) => void;
  change: (config: Record<string, string>) => void;
}) {
  const { kind, config } = node.data;
  const canMap =
    supportsMapping(kind) &&
    (kind !== "mongodb" ||
      config.valueMode === "mapping" ||
      !["insertMany", "aggregate"].includes(config.operation)) &&
    ((kind !== "mysql" && kind !== "postgres") ||
      config.operation !== "query" ||
      config.valueMode === "mapping") &&
    (kind !== "httpRequest" || hasRequestBody(config.method));
  const properties = definitions[kind].properties.filter(
    (property: NodeProperty) => {
      if (
        canMap &&
        config.valueMode === "mapping" &&
        ["value", "valueMode"].includes(property.key)
      )
        return false;
      if (
        kind === "mongodb" &&
        ["credentialId", "collection", "operation"].includes(property.key)
      )
        return false;
      if (
        (isConnector(kind) || kind === "redis") &&
        ["credentialId", "operation"].includes(property.key)
      )
        return false;
      // These composite editors own the other properties as well.
      if (isSourceKind(kind)) return property.key !== "credentialId";
      if (kind === "mongodbTrigger")
        return ["event", "filter"].includes(property.key);
      if (kind === "mysqlTrigger" || kind === "postgresTrigger")
        return ["start", "interval"].includes(property.key);
      if (kind === "postgres" || kind === "mysql")
        return ["offset", "limit", "direction", "valueMode", "value"].includes(
          property.key,
        );
      if (kind === "githubTrigger") return false;
      if (kind === "github")
        return ![
          "credentialId",
          "operation",
          "repository",
          "branch",
          "base",
        ].includes(property.key);
      if (
        kind === "driveTrigger" ||
        kind === "gmailTrigger" ||
        kind === "sheetsTrigger" ||
        kind === "googleDrive" ||
        kind === "googleSheets" ||
        kind === "gmailSend"
      )
        return property.key !== "credentialId";
      if (kind === "slackSend")
        return !["channel", "credentialId"].includes(property.key);
      if (kind === "httpRequest") return !!property.when;
      if (kind === "aggregate") return property.collection === "metrics";
      return true;
    },
  );
  const context = { node, graph };
  return (
    <>
      {" "}
      {(kind === "mysqlTrigger" ||
        kind === "postgresTrigger" ||
        kind === "postgres" ||
        kind === "mysql") && (
        <DatabaseSettings
          provider={
            kind === "mysqlTrigger" || kind === "mysql" ? "mysql" : "postgres"
          }
          trigger={kind === "mysqlTrigger" || kind === "postgresTrigger"}
          onUseSample={onUseSample}
          key={node.id}
          id={node.id}
          config={config}
          change={change}
        />
      )}
      {(kind === "mongodb" || kind === "mongodbTrigger") && (
        <MongodbSettings
          trigger={kind === "mongodbTrigger"}
          onUseSample={onUseSample}
          key={node.id}
          id={node.id}
          config={config}
          change={change}
        />
      )}
      {isConnector(kind) && (
        <ConnectorSettings
          id={node.id}
          kind={kind}
          config={config}
          change={change}
        />
      )}
      {kind === "redis" && (
        <RedisSettings
          key={node.id}
          id={node.id}
          config={config}
          change={change}
        />
      )}
      {isSourceKind(kind) && (
        <SourceConnection
          provider={sourceTriggers[kind].provider}
          id={config.credentialId}
          onChange={(credentialId) => change({ ...config, credentialId })}
        />
      )}
      <NodeForm
        properties={
          kind === "redis" || kind === "mongodb"
            ? properties.map((p) =>
                p.key === "value"
                  ? { ...p, control: "json" as const }
                  : p.key === "valueMode" && !canMap
                    ? {
                        ...p,
                        options: { fixed: "Fixed", expression: "Expression" },
                      }
                    : p,
              )
            : properties
        }
        defaults={definitions[kind].defaults}
        baseline={baseline}
        onReset={(key) => {
          const next = {
            ...config,
            [key]: (definitions[kind].defaults as Record<string, string>)[key],
          };
          const after = ports(kind, next);
          if (
            graph.edges.some(
              (edge) =>
                edge.source === node.id &&
                !after.includes(edge.sourceHandle ?? "out"),
            ) &&
            !window.confirm(
              "Resetting this parameter removes connected outputs. Continue?",
            )
          )
            return;
          change(next);
        }}
        idPrefix="setting"
        config={config}
        onChange={change}
        slots={{
          javascript: ({ id, value, change }) => (
            <CodeEditor
              key={node.id}
              id={id}
              mode={config.mode}
              value={value}
              change={change}
            />
          ),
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
            steps: ({ change }) => (
              <LoopSettings {...context} change={change} />
            ),
            metrics: () => <AggregateSettings {...context} change={change} />,
            duplicates: ({ change }) => (
              <DuplicatePreview {...context} change={change} />
            ),
            sort: ({ change }) => <SortRules {...context} change={change} />,
            filter: ({ change }) => (
              <FilterRules {...context} change={change} />
            ),
            switch: ({ change }) => (
              <SwitchRules {...context} change={change} />
            ),
          },
        }}
      />
      {canMap && <MappingField {...context} change={change} />}
    </>
  );
}
