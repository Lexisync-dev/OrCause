import type { PlaygroundVersion } from "@workflow/contracts";
import {
  definitions,
  googlePollerFor,
  initialConfig,
  isSourceKind,
  isTransform,
  isTrigger,
  type NodeDefinition,
  sourceTriggers,
} from "@workflow/node-definitions";
import {
  Button,
  Choice,
  ChoiceOption,
  Label,
  motionPresets,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@workflow/ui";
import {
  CircleAlert,
  Info,
  Layers,
  Maximize2,
  MousePointer2,
  Pencil,
  Trash2,
  X,
} from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useId, useRef } from "react";
import s from "../builder.module.css";
import { ErrorSettings } from "../integrations/ErrorSettings";
import {
  ErrorTriggerPanel,
  FailureSource,
} from "../integrations/ErrorTriggerPanel";
import { GitHubSettings } from "../integrations/GitHubSettings";
import { githubExample } from "../integrations/GithubTriggerPanel";
import { GoogleAccount } from "../integrations/GoogleAccount";
import { HttpSettings } from "../integrations/HttpSettings";
import { SchedulePanel, ScheduleSettings } from "../integrations/SchedulePanel";
import { SlackSettings } from "../integrations/SlackSettings";
import { SlackTriggerPreview } from "../integrations/SlackTriggerPreview";
import { SubWorkflowSettings } from "../integrations/SubWorkflowSettings";
import { WebhookPanel } from "../integrations/WebhookPanel";
import type { Draft, Tile } from "../model/graph";
import { Glyph } from "../nodes/NodeGlyph";
import { descriptions } from "../nodes/node-descriptions";
import v from "../validation/validation.module.css";
import { AppendPreview } from "./AppendPreview";
import { InspectorLinks, InspectorNavigation } from "./InspectorNavigation";
import styles from "./inspector.module.css";
import { JoinSettings } from "./JoinSettings";
import { LimitPreview } from "./LimitPreview";
import { NodeParameters } from "./NodeParameters";
import { ParameterTools } from "./ParameterTools";
import { SplitOutPreview } from "./SplitOutPreview";
import { TransformSettings } from "./TransformSettings";
export function Inspector({
  baseline,
  tab = "parameters",
  setTab,
  navigate,
  breakpoint,
  graph = { nodes: [], edges: [] },
  node,
  version,
  savedCurrent,
  onUseSample,
  selection,
  issues,
  update,
  remove,
  expand,
  close,
}: {
  baseline?: Tile["data"];
  tab?: string;
  setTab: (tab: string) => void;
  navigate?: (id: string) => void;
  breakpoint?: { checked: boolean; toggle: () => void };
  graph?: Pick<Draft, "nodes" | "edges">;
  node?: Tile;
  version?: PlaygroundVersion;
  savedCurrent?: boolean;
  onUseSample?: (sample: string) => void;
  selection?: { count: number; connections: number; hasTrigger: boolean };
  issues?: string[];
  update: (data: Tile["data"]) => void;
  remove: () => void;
  expand?: () => void;
  close: () => void;
}) {
  const heading = useRef<HTMLDivElement>(null);
  const data = node?.data;
  const definition: NodeDefinition | undefined = data && definitions[data.kind];
  return (
    <section aria-label="Inspector" className={styles.inspector}>
      <div ref={heading} tabIndex={-1} className={styles.header}>
        {data && definition ? (
          <>
            <Glyph kind={data.kind} />
            <div className={styles.identity}>
              <label className={styles.name}>
                <span className="sr-only">Node name</span>
                <input
                  id="node-name"
                  maxLength={120}
                  placeholder={definition.name}
                  value={data.label}
                  onChange={(e) => update({ ...data, label: e.target.value })}
                />
                <Pencil size={12} />
              </label>
              <h2>
                {!data.label || data.label === definition.name
                  ? descriptions[data.kind]
                  : definition.name}
              </h2>
            </div>
          </>
        ) : (
          <h2>Inspector</h2>
        )}
        {expand && (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Expand node editor"
            title="Expand node editor"
            onClick={expand}
          >
            <Maximize2 />
          </Button>
        )}
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Close inspector"
          onClick={close}
        >
          <X />
        </Button>
      </div>
      {node && data && definition ? (
        <div className={styles.body} key={node.id}>
          {!!issues?.length && (
            <div className={v.errors} role="status">
              {issues.map((issue) => (
                <p className={styles.issue} key={issue}>
                  <CircleAlert size={14} />
                  {issue}
                </p>
              ))}
            </div>
          )}
          <InspectorPanels
            node={node}
            tab={tab}
            setTab={setTab}
            baseline={baseline}
            links={
              navigate && (
                <InspectorLinks
                  node={node}
                  graph={graph}
                  navigate={(id) => {
                    navigate(id);
                    heading.current?.focus({ preventScroll: true });
                  }}
                />
              )
            }
            parameters={
              <div className={styles.fields}>
                {isTrigger(data.kind) && (
                  <div className={s.field}>
                    <Label htmlFor="trigger-kind">Trigger type</Label>
                    <Choice
                      id="trigger-kind"
                      value={data.kind}
                      onValueChange={(chosenValue) => {
                        const kind =
                          chosenValue === "redisTrigger"
                            ? "redisTrigger"
                            : chosenValue === "rabbitmqTrigger"
                              ? "rabbitmqTrigger"
                              : chosenValue === "kafkaTrigger"
                                ? "kafkaTrigger"
                                : chosenValue === "telegramTrigger"
                                  ? "telegramTrigger"
                                  : chosenValue === "s3Trigger"
                                    ? "s3Trigger"
                                    : chosenValue === "mongodbTrigger"
                                      ? "mongodbTrigger"
                                      : chosenValue === "mysqlTrigger"
                                        ? "mysqlTrigger"
                                        : chosenValue === "postgresTrigger"
                                          ? "postgresTrigger"
                                          : chosenValue === "driveTrigger"
                                            ? "driveTrigger"
                                            : chosenValue === "gmailTrigger"
                                              ? "gmailTrigger"
                                              : chosenValue === "sheetsTrigger"
                                                ? "sheetsTrigger"
                                                : chosenValue ===
                                                    "notionTrigger"
                                                  ? "notionTrigger"
                                                  : chosenValue ===
                                                      "slackTrigger"
                                                    ? "slackTrigger"
                                                    : chosenValue ===
                                                        "githubTrigger"
                                                      ? "githubTrigger"
                                                      : chosenValue ===
                                                          "errorTrigger"
                                                        ? "errorTrigger"
                                                        : chosenValue ===
                                                            "schedule"
                                                          ? "schedule"
                                                          : chosenValue ===
                                                              "webhook"
                                                            ? "webhook"
                                                            : "manual";
                        update({
                          kind,
                          label:
                            data.label === definition.name
                              ? definitions[kind].name
                              : data.label,
                          config: initialConfig(kind),
                        });
                      }}
                    >
                      <ChoiceOption value="manual">Manual trigger</ChoiceOption>
                      <ChoiceOption value="errorTrigger">
                        Error Trigger
                      </ChoiceOption>
                      <ChoiceOption value="schedule">
                        Schedule Trigger
                      </ChoiceOption>
                      <ChoiceOption value="driveTrigger">
                        Google Drive Trigger
                      </ChoiceOption>
                      <ChoiceOption value="gmailTrigger">
                        Gmail Trigger
                      </ChoiceOption>
                      <ChoiceOption value="sheetsTrigger">
                        Google Sheets Trigger
                      </ChoiceOption>
                      <ChoiceOption value="notionTrigger">
                        Notion Trigger
                      </ChoiceOption>
                      <ChoiceOption value="slackTrigger">
                        Slack Trigger
                      </ChoiceOption>
                      <ChoiceOption value="redisTrigger">
                        Redis Trigger
                      </ChoiceOption>
                      <ChoiceOption value="rabbitmqTrigger">
                        RabbitMQ Trigger
                      </ChoiceOption>
                      <ChoiceOption value="kafkaTrigger">
                        Kafka Trigger
                      </ChoiceOption>
                      <ChoiceOption value="telegramTrigger">
                        Telegram Trigger
                      </ChoiceOption>
                      <ChoiceOption value="s3Trigger">
                        Amazon S3 Trigger
                      </ChoiceOption>
                      <ChoiceOption value="mongodbTrigger">
                        MongoDB Trigger
                      </ChoiceOption>
                      <ChoiceOption value="mysqlTrigger">
                        MySQL Trigger
                      </ChoiceOption>
                      <ChoiceOption value="postgresTrigger">
                        PostgreSQL Trigger
                      </ChoiceOption>
                      <ChoiceOption value="githubTrigger">
                        GitHub Trigger
                      </ChoiceOption>
                      <ChoiceOption value="webhook">
                        Webhook Trigger
                      </ChoiceOption>
                    </Choice>
                  </div>
                )}
                {data.kind === "errorTrigger" && (
                  <FailureSource
                    workflowId={version?.id}
                    value={data.config.sourceWorkflowId}
                    change={(sourceWorkflowId) =>
                      update({ ...data, config: { sourceWorkflowId } })
                    }
                  />
                )}
                {data.kind === "webhook" && (
                  <p className={s.hint}>
                    {graph.nodes.some((n) => n.data.kind === "respondToWebhook")
                      ? "Live requests wait up to 10 seconds for Respond to Webhook."
                      : "Live requests return 202 immediately. Add Respond to Webhook to customize the response."}
                  </p>
                )}
                {data.kind === "schedule" && (
                  <ScheduleSettings
                    config={data.config}
                    change={(config) => update({ ...data, config })}
                  />
                )}
                {data.kind === "subWorkflow" && (
                  <SubWorkflowSettings
                    workflowId={version?.id}
                    value={data.config.versionId}
                    change={(versionId) =>
                      update({ ...data, config: { ...data.config, versionId } })
                    }
                  />
                )}
                {(data.kind === "github" || data.kind === "githubTrigger") && (
                  <GitHubSettings
                    trigger={data.kind === "githubTrigger"}
                    config={data.config}
                    change={(config) => update({ ...data, config })}
                  />
                )}
                {data.kind === "githubTrigger" && onUseSample && (
                  <Button
                    variant="outline"
                    onClick={() => onUseSample(githubExample(data.config))}
                  >
                    Use example event for previews
                  </Button>
                )}
                {data.kind === "notionTrigger" && onUseSample && (
                  <Button
                    variant="outline"
                    onClick={() =>
                      onUseSample(
                        JSON.stringify(
                          {
                            method: "POST",
                            headers: { "content-type": "application/json" },
                            query: {},
                            eventId: "00000000000000000000000000000001",
                            body: {
                              provider: "notion",
                              type: data.config.event,
                              data: {
                                pageId:
                                  data.config.pageId
                                    ?.replaceAll("-", "")
                                    .toLowerCase() ||
                                  "00000000000000000000000000000002",
                                timestamp: "2026-01-01T00:00:00.000Z",
                              },
                            },
                          },
                          null,
                          2,
                        ),
                      )
                    }
                  >
                    Use example event for previews
                  </Button>
                )}
                {data.kind === "slackTrigger" && (
                  <SlackTriggerPreview
                    config={data.config}
                    useSample={onUseSample}
                  />
                )}
                {(data.kind === "driveTrigger" ||
                  data.kind === "gmailTrigger" ||
                  data.kind === "sheetsTrigger" ||
                  data.kind === "googleDrive" ||
                  data.kind === "googleSheets" ||
                  data.kind === "gmailSend") && (
                  <GoogleAccount
                    kind={data.kind}
                    id={data.config.credentialId}
                    select={(credentialId) =>
                      update({
                        ...data,
                        config: { ...data.config, credentialId },
                      })
                    }
                  />
                )}
                {data.kind === "slackSend" && (
                  <SlackSettings
                    config={data.config}
                    change={(config) => update({ ...data, config })}
                  />
                )}
                {data.kind === "httpRequest" && (
                  <HttpSettings
                    config={data.config}
                    change={(config) => update({ ...data, config })}
                  />
                )}
                {isTransform(data.kind) && (
                  <TransformSettings
                    key={node.id}
                    kind={data.kind}
                    graph={graph}
                    node={node}
                    change={(config) => update({ ...data, config })}
                  />
                )}
                {data.kind === "join" && (
                  <JoinSettings
                    node={node}
                    graph={graph}
                    change={(config) => update({ ...data, config })}
                  />
                )}
                {!isTransform(data.kind) &&
                  data.kind !== "join" &&
                  data.kind !== "schedule" &&
                  data.kind !== "subWorkflow" &&
                  data.kind !== "errorTrigger" && (
                    <NodeParameters
                      onUseSample={onUseSample}
                      baseline={
                        baseline?.kind === data.kind ? baseline.config : {}
                      }
                      node={node}
                      graph={graph}
                      change={(config) => update({ ...data, config })}
                    />
                  )}
                {data.kind === "append" && (
                  <AppendPreview node={node} graph={graph} />
                )}
                {data.kind === "limit" && (
                  <LimitPreview node={node} graph={graph} />
                )}
                {data.kind === "splitOut" && (
                  <SplitOutPreview node={node} graph={graph} />
                )}
                <p className={styles.help}>
                  <Info size={14} />
                  {definition.hint}
                </p>
              </div>
            }
            settings={
              <div className={styles.settings}>
                <dl className={styles.metadata}>
                  <dt>Operation</dt>
                  <dd>
                    {definition.name} · v{definition.version}
                  </dd>
                  <dt>Node ID</dt>
                  <dd className="font-mono select-all">{node.id}</dd>
                </dl>
                {breakpoint && (
                  <div className="flex items-center justify-between gap-2 border-b py-3">
                    <div>
                      <Label htmlFor="node-breakpoint">Breakpoint</Label>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Pause here during debug runs.
                      </p>
                    </div>
                    <Switch
                      id="node-breakpoint"
                      checked={breakpoint.checked}
                      onCheckedChange={breakpoint.toggle}
                    />
                  </div>
                )}
                <ErrorSettings
                  expanded
                  kind={data.kind}
                  config={data.config}
                  change={(config) => update({ ...data, config })}
                />
                {isTrigger(data.kind) && version && (
                  <>
                    <ErrorTriggerPanel
                      version={version}
                      saved={!!savedCurrent}
                      failure={data.kind === "errorTrigger"}
                    />
                    <SchedulePanel
                      version={version}
                      saved={!!savedCurrent}
                      schedule={data.kind === "schedule"}
                    />
                    <WebhookPanel
                      key={version.id}
                      version={version}
                      saved={!!savedCurrent}
                      source={
                        isSourceKind(data.kind)
                          ? sourceTriggers[data.kind]
                          : undefined
                      }
                      mongodb={
                        data.kind === "mongodbTrigger" ? data.config : undefined
                      }
                      mysql={
                        data.kind === "mysqlTrigger" ? data.config : undefined
                      }
                      postgres={
                        data.kind === "postgresTrigger"
                          ? data.config
                          : undefined
                      }
                      google={googlePollerFor(data.kind)}
                      notion={data.kind === "notionTrigger"}
                      slack={data.kind === "slackTrigger"}
                      github={
                        data.kind === "githubTrigger" ? data.config : undefined
                      }
                      webhook={data.kind === "webhook"}
                      onUseSample={onUseSample}
                    />
                  </>
                )}
                {data.kind === "webhook" && !version && (
                  <p className={s.hint}>
                    Save this draft to listen for a test event.
                  </p>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  className={styles.remove}
                  onClick={remove}
                >
                  <Trash2 />
                  Delete node
                </Button>
              </div>
            }
          />
        </div>
      ) : selection && selection.count > 1 ? (
        <div className={styles.empty}>
          <Layers size={22} />
          <h3>{selection.count} nodes selected</h3>
          <p>
            {selection.connections} internal{" "}
            {selection.connections === 1 ? "connection" : "connections"}
          </p>
          <p>Drag to move the group. Select one node to edit its settings.</p>
          {selection.hasTrigger && (
            <p>Deselect the trigger to duplicate this group.</p>
          )}
        </div>
      ) : (
        <div className={styles.empty}>
          <MousePointer2 size={22} />
          <h3>No node selected</h3>
          <p>Select a node on the canvas to edit its settings.</p>
        </div>
      )}
      {navigate && graph.nodes.length > 0 && (
        <InspectorNavigation node={node} graph={graph} navigate={navigate} />
      )}
    </section>
  );
}

function InspectorPanels({
  node,
  tab,
  setTab,
  baseline,
  links,
  parameters,
  settings,
}: {
  node: Tile;
  tab: string;
  setTab: (tab: string) => void;
  baseline?: Tile["data"];
  links?: React.ReactNode;
  parameters: React.ReactNode;
  settings: React.ReactNode;
}) {
  const indicator = useId();
  const reduced = useReducedMotion();
  const pages = [
    { id: "parameters", title: "Parameters", content: parameters },
    { id: "settings", title: "Settings", content: settings },
    ...(links ? [{ id: "links", title: "Links", content: links }] : []),
  ];
  return (
    <Tabs value={tab} onValueChange={setTab} className={styles.panels}>
      <div className={styles.bar}>
        <TabsList
          aria-label="Node configuration"
          variant="line"
          className={styles.tabs}
        >
          {pages.map(({ id, title }) => (
            <TabsTrigger key={id} value={id}>
              {title}
              {tab === id && (
                <motion.span
                  aria-hidden
                  className={styles.indicator}
                  layoutId={reduced ? undefined : indicator}
                  transition={motionPresets.layout}
                />
              )}
            </TabsTrigger>
          ))}
        </TabsList>
        <ParameterTools
          node={node}
          baseline={baseline}
          switchTab={setTab}
          compact={!!links}
        />
      </div>
      {pages.map(({ id, content }) => (
        <TabsContent key={id} value={id} forceMount className={styles.panel}>
          <motion.div
            initial={reduced ? false : { opacity: 0, x: 6 }}
            animate={
              tab === id
                ? { opacity: 1, x: 0 }
                : { opacity: 0, x: reduced ? 0 : 6 }
            }
            transition={reduced ? motionPresets.instant : motionPresets.enter}
          >
            {id === "links" && tab !== id ? null : content}
          </motion.div>
        </TabsContent>
      ))}
    </Tabs>
  );
}
