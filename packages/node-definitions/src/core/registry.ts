import { policyDefaults, readPolicy, supportsPolicy } from "@workflow/errors";
import { createRegistry, indexDefinitions } from "@workflow/sdk";
import type {
  OutputPort,
  PlaygroundKind,
  PlaygroundNode,
} from "@workflow/types";
import { appendDefinition } from "../flow-control/append";
import { conditionDefinition } from "../flow-control/condition";
import { humanApprovalDefinition } from "../flow-control/human-approval";
import { joinDefinition } from "../flow-control/join";
import { loopDefinition, loopSteps } from "../flow-control/loop-over-items";
import { mergeDefinition } from "../flow-control/merge";
import { subWorkflowDefinition } from "../flow-control/sub-workflow";
import { switchDefinition } from "../flow-control/switch";
import { waitDefinition } from "../flow-control/wait";
import {
  validateCallback,
  waitForWebhookDefinition,
} from "../flow-control/wait-for-webhook";
import { connectorDefinitions, isConnector } from "../integrations/connectors";
import { mysqlDefinition, postgresDefinition } from "../integrations/database";
import { driveDefinition } from "../integrations/drive";
import { githubDefinition, validateGitHubDraft } from "../integrations/github";
import { gmailDefinition } from "../integrations/gmail";
import {
  httpRequestDefinition,
  validateHttpDraft,
} from "../integrations/http-request";
import { mongodbDefinition } from "../integrations/mongodb";
import { redisDefinition } from "../integrations/redis";
import { sheetsDefinition } from "../integrations/sheets";
import { slackDefinition, validateSlackDraft } from "../integrations/slack";
import { outputDefinition } from "../outputs/output";
import { respondToWebhookDefinition } from "../outputs/respond-to-webhook";
import { stopAndErrorDefinition } from "../outputs/stop-and-error";
import { aggregateDefinition, metricRules } from "../transformations/aggregate";
import { codeDefinition } from "../transformations/code";
import { dateTimeDefinition } from "../transformations/date-time";
import { filterDefinition, filterRules } from "../transformations/filter";
import { flattenDefinition } from "../transformations/flatten";
import { groupByDefinition, groupKeys } from "../transformations/group-by";
import { limitDefinition } from "../transformations/limit";
import { mathDefinition } from "../transformations/math";
import { removeDuplicatesDefinition } from "../transformations/remove-duplicates";
import { setDefinition } from "../transformations/set";
import { sortDefinition, sortRules } from "../transformations/sort";
import { splitOutDefinition } from "../transformations/split-out";
import { textDefinition } from "../transformations/text";
import {
  mysqlTriggerDefinition,
  postgresTriggerDefinition,
  validateMysqlTrigger,
  validatePostgresTrigger,
} from "../triggers/database";
import { errorTriggerDefinition } from "../triggers/error-trigger";
import {
  githubTriggerDefinition,
  validateGithubTrigger,
} from "../triggers/github";
import { googleTrigger } from "../triggers/google";
import { manualDefinition } from "../triggers/manual";
import {
  mongodbTriggerDefinition,
  validateMongodbTrigger,
} from "../triggers/mongodb";
import { notionTriggerDefinition } from "../triggers/notion";
import { scheduleDefinition } from "../triggers/schedule";
import { slackTriggerDefinition } from "../triggers/slack";
import {
  isSourceKind,
  sourceDefinitions,
  validateSource,
} from "../triggers/sources";
import { validateWebhook, webhookDefinition } from "../triggers/webhook";
import type { InputPort, NodeDefinition } from "./node-definition";
import { checkJson, invalid, object } from "./validation";
export const definitions = indexDefinitions({
  manual: manualDefinition,
  schedule: scheduleDefinition,
  errorTrigger: errorTriggerDefinition,
  webhook: webhookDefinition,
  ...sourceDefinitions,
  mongodbTrigger: mongodbTriggerDefinition,
  mysqlTrigger: mysqlTriggerDefinition,
  postgresTrigger: postgresTriggerDefinition,
  githubTrigger: githubTriggerDefinition,
  driveTrigger: googleTrigger("drive"),
  gmailTrigger: googleTrigger("gmail"),
  sheetsTrigger: googleTrigger("sheets"),
  notionTrigger: notionTriggerDefinition,
  slackTrigger: slackTriggerDefinition,
  httpRequest: httpRequestDefinition,
  github: githubDefinition,
  postgres: postgresDefinition,
  ...connectorDefinitions,
  redis: redisDefinition,
  mongodb: mongodbDefinition,
  mysql: mysqlDefinition,
  googleDrive: driveDefinition,
  googleSheets: sheetsDefinition,
  gmailSend: gmailDefinition,
  slackSend: slackDefinition,
  set: setDefinition,
  math: mathDefinition,
  code: codeDefinition,
  splitOut: splitOutDefinition,
  filter: filterDefinition,
  sort: sortDefinition,
  limit: limitDefinition,
  removeDuplicates: removeDuplicatesDefinition,
  groupBy: groupByDefinition,
  flatten: flattenDefinition,
  dateTime: dateTimeDefinition,
  text: textDefinition,
  aggregate: aggregateDefinition,
  loopOverItems: loopDefinition,
  humanApproval: humanApprovalDefinition,
  wait: waitDefinition,
  waitForWebhook: waitForWebhookDefinition,
  subWorkflow: subWorkflowDefinition,
  condition: conditionDefinition,
  switch: switchDefinition,
  join: joinDefinition,
  append: appendDefinition,
  merge: mergeDefinition,
  stopAndError: stopAndErrorDefinition,
  respondToWebhook: respondToWebhookDefinition,
  output: outputDefinition,
} satisfies Record<PlaygroundKind, NodeDefinition>);
// Keep earlier schemas here as new versions become the authoring defaults.
const versions = createRegistry<NodeDefinition>(Object.values(definitions));

export function initialConfig(kind: PlaygroundKind): Record<string, string> {
  const definition: NodeDefinition = definitions[kind];
  return {
    ...definition.defaults,
    ...(definition.versioned && {
      definitionVersion: String(definition.version),
    }),
  };
}

export function definitionFor(
  kind: PlaygroundKind,
  config: Record<string, unknown>,
) {
  try {
    return versions.resolve(kind, config);
  } catch {
    return invalid(`Unsupported definition version for ${kind}.`);
  }
}

export function inputPorts(kind: PlaygroundKind): readonly InputPort[] {
  if (isTrigger(kind)) return [];
  const definition: NodeDefinition = definitions[kind];
  return definition.inputs ?? [{ id: "in", label: "Input" }];
}
export function outputPorts(
  kind: PlaygroundKind,
  config: Record<string, string> = initialConfig(kind),
): OutputPort[] {
  const definition = definitionFor(kind, config);
  if (supportsPolicy(kind) && config.onError === "route")
    return [
      { id: "out", label: "Success" },
      { id: "error", label: "Error", color: "var(--destructive)" },
    ];
  return (
    definition.resolvePorts?.(config) ??
    definition.ports.map((id) => ({ id, label: id }))
  );
}
export const ports = (kind: PlaygroundKind, config?: Record<string, string>) =>
  outputPorts(kind, config).map((p) => p.id);
export function portPosition(index: number, count: number) {
  return (index + 0.5) / count;
}
export function supportsMapping(kind: PlaygroundKind) {
  return (
    isConnector(kind) ||
    kind === "redis" ||
    kind === "mongodb" ||
    kind === "mysql" ||
    kind === "postgres" ||
    kind === "set" ||
    kind === "respondToWebhook" ||
    kind === "httpRequest"
  );
}
export function validateNode(
  { id, kind, config }: PlaygroundNode,
  draft: boolean,
) {
  if (
    typeof id !== "string" ||
    !/^[a-zA-Z0-9_-]{1,64}$/.test(id) ||
    typeof kind !== "string" ||
    !Object.hasOwn(definitions, kind)
  )
    invalid("Invalid node ID or unsupported node type.");
  if (!object(config)) invalid(`Invalid settings for ${kind}.`);
  const definition = definitionFor(kind, config);
  // Versions saved before expression support always use literal values.
  if ("valueMode" in definition.defaults && !Object.hasOwn(config, "valueMode"))
    config = { ...config, valueMode: "fixed" };
  if (
    Object.keys(config).some(
      (k) =>
        k !== "definitionVersion" &&
        !Object.hasOwn(definition.defaults, k) &&
        !(supportsPolicy(kind) && Object.hasOwn(policyDefaults, k)),
    ) ||
    Object.keys(definition.defaults).some((k) => typeof config[k] !== "string")
  )
    invalid(`Invalid settings for ${kind}.`);
  if (supportsPolicy(kind) && !readPolicy(kind, config))
    invalid(
      "Choose a valid error policy, 0–5 local retries and a 0–3600 second delay.",
    );
  if (config.valueMode === "mapping" && !supportsMapping(kind))
    invalid("This node does not support data mapping.");
  checkJson(config);
  if (isSourceKind(kind) && draft) validateSource(kind, config, true);
  if (kind === "mongodbTrigger" && draft) validateMongodbTrigger(config, true);
  if (kind === "mysqlTrigger" && draft) validateMysqlTrigger(config, true);
  if (kind === "postgresTrigger" && draft)
    validatePostgresTrigger(config, true);
  if (kind === "githubTrigger" && draft) validateGithubTrigger(config, true);
  if (kind === "webhook" && draft) validateWebhook(config, true);
  if (kind === "waitForWebhook" && draft) validateCallback(config, true);
  if (kind === "httpRequest") validateHttpDraft(config);
  if (kind === "github" && draft) validateGitHubDraft(config);
  if (kind === "slackSend" && draft) validateSlackDraft(config);
  if (draft) {
    if (kind === "append") appendDefinition.validate(config);
    if (kind === "filter") filterRules(config.rules);
    if (kind === "sort") sortRules(config.rules);
    if (kind === "groupBy") groupKeys(config.keys);
    if (kind === "aggregate") metricRules(config.metrics);
    if (kind === "loopOverItems") loopSteps(config.steps);
    outputPorts(kind, config);
    return;
  }
  definition.validate(config);
}

export function isTrigger(kind: string) {
  return (
    kind === "errorTrigger" ||
    kind === "manual" ||
    kind === "driveTrigger" ||
    kind === "gmailTrigger" ||
    kind === "sheetsTrigger" ||
    kind === "notionTrigger" ||
    kind === "slackTrigger" ||
    isSourceKind(kind) ||
    kind === "mongodbTrigger" ||
    kind === "mysqlTrigger" ||
    kind === "postgresTrigger" ||
    kind === "githubTrigger" ||
    kind === "webhook" ||
    kind === "schedule"
  );
}
