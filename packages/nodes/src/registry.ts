import type { NodeExecutor } from "@workflow/engine";
import { definitionFor, definitions } from "@workflow/node-definitions";
import { bindExecutors } from "@workflow/sdk";
import type { PlaygroundKind } from "@workflow/types";
import { execute as append } from "./flow-control/append/execute";
import { execute as condition } from "./flow-control/condition/execute";
import { execute as humanApproval } from "./flow-control/human-approval/execute";
import { execute as join } from "./flow-control/join/execute";
import { execute as loopOverItems } from "./flow-control/loop-over-items/execute";
import { execute as merge } from "./flow-control/merge/execute";
import { execute as subWorkflow } from "./flow-control/sub-workflow/execute";
import { execute as routeSwitch } from "./flow-control/switch/execute";
import { execute as wait } from "./flow-control/wait/execute";
import { execute as waitForWebhook } from "./flow-control/wait-for-webhook/execute";
import { connectorBindings } from "./integrations/connectors";
import { execute as googleDrive } from "./integrations/drive/execute";
import { execute as github } from "./integrations/github/execute";
import { execute as gmailSend } from "./integrations/gmail/execute";
import { execute as httpRequest } from "./integrations/http-request/execute";
import { execute as mongodb } from "./integrations/mongodb/execute";
import { execute as mysql } from "./integrations/mysql/execute";
import { execute as postgres } from "./integrations/postgres/execute";
import { execute as redis } from "./integrations/redis/execute";
import { execute as googleSheets } from "./integrations/sheets/execute";
import { execute as slackSend } from "./integrations/slack/execute";
import { execute as output } from "./outputs/output/execute";
import { execute as respondToWebhook } from "./outputs/respond-to-webhook/execute";
import { execute as stopAndError } from "./outputs/stop-and-error/execute";
import { execute as aggregate } from "./transformations/aggregate/execute";
import { execute as code } from "./transformations/code/execute";
import { execute as filter } from "./transformations/filter/execute";
import { execute as limit } from "./transformations/limit/execute";
import { execute as math } from "./transformations/math/execute";
import { execute as removeDuplicates } from "./transformations/remove-duplicates/execute";
import { execute as set } from "./transformations/set/execute";
import { execute as sort } from "./transformations/sort/execute";
import { execute as splitOut } from "./transformations/split-out/execute";
import { transformation } from "./transformations/transform";
import { execute as eventTrigger } from "./triggers/event/execute";
import { execute as manual } from "./triggers/manual/execute";

// Check pins again at the worker boundary, including for lease-bound handlers.
export function checkNodeVersion(
  kind: string,
  config: Record<string, unknown>,
) {
  if (Object.hasOwn(definitions, kind))
    definitionFor(kind as PlaygroundKind, config);
}
const groupBy = transformation("groupBy");
const flatten = transformation("flatten");
const dateTime = transformation("dateTime");
const text = transformation("text");
// Keep all three permissions independent and opt-in.
export const { handlers, previewHandlers, retryableKinds, replayableKinds } =
  bindExecutors<PlaygroundKind, NodeExecutor>(definitions, {
    manual: [manual, "preview", "retry", "replay"],
    driveTrigger: [eventTrigger, "retry", "replay"],
    gmailTrigger: [eventTrigger, "retry", "replay"],
    sheetsTrigger: [eventTrigger, "retry", "replay"],
    notionTrigger: [eventTrigger, "retry", "replay"],
    slackTrigger: [eventTrigger, "retry", "replay"],
    redisTrigger: [eventTrigger, "retry", "replay"],
    rabbitmqTrigger: [eventTrigger, "retry", "replay"],
    kafkaTrigger: [eventTrigger, "retry", "replay"],
    telegramTrigger: [eventTrigger, "retry", "replay"],
    s3Trigger: [eventTrigger, "retry", "replay"],
    mongodbTrigger: [eventTrigger, "retry", "replay"],
    mysqlTrigger: [eventTrigger, "retry", "replay"],
    postgresTrigger: [eventTrigger, "retry", "replay"],
    githubTrigger: [eventTrigger, "retry", "replay"],
    webhook: [eventTrigger, "retry", "replay"],
    schedule: [eventTrigger, "preview", "retry", "replay"],
    errorTrigger: [eventTrigger, "preview", "retry", "replay"],
    httpRequest: [httpRequest],
    github: [github],
    postgres: [postgres],
    ...connectorBindings,
    redis: [redis],
    mongodb: [mongodb],
    mysql: [mysql],
    googleDrive: [googleDrive],
    googleSheets: [googleSheets],
    gmailSend: [gmailSend],
    slackSend: [slackSend],
    code: [code, "preview"],
    set: [set, "preview", "retry", "replay"],
    math: [math, "preview", "retry", "replay"],
    splitOut: [splitOut, "preview", "retry", "replay"],
    filter: [filter, "preview", "retry", "replay"],
    sort: [sort, "preview", "retry", "replay"],
    limit: [limit, "preview", "retry", "replay"],
    removeDuplicates: [removeDuplicates, "preview", "retry", "replay"],
    groupBy: [groupBy, "preview", "retry", "replay"],
    flatten: [flatten, "preview", "retry", "replay"],
    dateTime: [dateTime, "preview", "retry", "replay"],
    text: [text, "preview", "retry", "replay"],
    aggregate: [aggregate, "preview", "retry", "replay"],
    loopOverItems: [loopOverItems, "preview", "retry", "replay"],
    wait: [wait, "preview", "retry", "replay"],
    waitForWebhook: [waitForWebhook, "replay"],
    humanApproval: [humanApproval, "replay"],
    subWorkflow: [subWorkflow, "replay"],
    condition: [condition, "preview", "retry", "replay"],
    switch: [routeSwitch, "preview", "retry", "replay"],
    join: [join, "preview", "retry", "replay"],
    append: [append, "preview", "retry", "replay"],
    merge: [merge, "preview", "retry", "replay"],
    respondToWebhook: [respondToWebhook, "replay"],
    stopAndError: [stopAndError, "preview", "replay"],
    output: [output, "preview", "retry", "replay"],
  });
