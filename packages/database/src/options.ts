import { postgresConfig } from "@workflow/config";
import { CredentialEntity } from "./entities/credential.entity";
import { LoopBatchEntity } from "./entities/loop-batch.entity";
import { NodeAttemptEntity } from "./entities/node-attempt.entity";
import { WorkflowRunTransitionEntity } from "./entities/run-transition.entity";
import {
  IntegrationEventEntity,
  TriggerSubscriptionEntity,
} from "./entities/trigger-subscription.entity";
import { UserEntity } from "./entities/user.entity";
import { WorkflowEntity } from "./entities/workflow.entity";
import { WorkflowEdgeEntity } from "./entities/workflow-edge.entity";
import { WorkflowErrorHandlerEntity } from "./entities/workflow-error-handler.entity";
import { WorkflowNodeEntity } from "./entities/workflow-node.entity";
import { WorkflowRunEntity } from "./entities/workflow-run.entity";
import { WorkflowRunApprovalEntity } from "./entities/workflow-run-approval.entity";
import { WorkflowRunCallbackEntity } from "./entities/workflow-run-callback.entity";
import {
  ScheduleOccurrenceEntity,
  WorkflowScheduleEntity,
} from "./entities/workflow-schedule.entity";
import { WorkflowTriggerEntity } from "./entities/workflow-trigger.entity";
import { WorkflowTriggerEventEntity } from "./entities/workflow-trigger-event.entity";
import { WorkflowVersionEntity } from "./entities/workflow-version.entity";
import { WorkspaceEntity } from "./entities/workspace.entity";
import { WorkspaceMemberEntity } from "./entities/workspace-member.entity";
import { InitialWorkflows1797434000000 } from "./migrations/1797434000000-initial-workflows";
import { WorkflowGraph1797438000000 } from "./migrations/1797438000000-workflow-graph";
import { RunTransitions1797456000000 } from "./migrations/1797456000000-run-transitions";
import { WorkerLeases1797460000000 } from "./migrations/1797460000000-worker-leases";
import { Playground1797470000000 } from "./migrations/1797470000000-playground";
import { RunRetries1797480000000 } from "./migrations/1797480000000-run-retries";
import { RunReruns1797490000000 } from "./migrations/1797490000000-run-reruns";
import { CanvasAnnotations1797500000000 } from "./migrations/1797500000000-canvas-annotations";
import { Credentials1797510000000 } from "./migrations/1797510000000-credentials";
import { Webhooks1797520000000 } from "./migrations/1797520000000-webhooks";
import { Schedules1797530000000 } from "./migrations/1797530000000-schedules";
import { LoopBatches1797540000000 } from "./migrations/1797540000000-loop-batches";
import { DurableWait1797550000000 } from "./migrations/1797550000000-durable-wait";
import { ErrorHandlers1797560000000 } from "./migrations/1797560000000-error-handlers";
import { WorkflowOrganization1797570000000 } from "./migrations/1797570000000-workflow-organization";
import { RunBreakpoints1797580000000 } from "./migrations/1797580000000-run-breakpoints";
import { Step1797590000000 } from "./migrations/1797590000000-step";
import { Templates1797600000000 } from "./migrations/1797600000000-templates";
import { Debug1797610000000 } from "./migrations/1797610000000-debug";
import { NotificationReceipts1797620000000 } from "./migrations/1797620000000-notification-receipts";
import { SubWorkflows1797630000000 } from "./migrations/1797630000000-sub-workflows";
import { WebhookCallbacks1797640000000 } from "./migrations/1797640000000-webhook-callbacks";
import { HumanApprovals1797650000000 } from "./migrations/1797650000000-human-approvals";
import { Slack1797660000000 } from "./migrations/1797660000000-slack";
import { Github1797670000000 } from "./migrations/1797670000000-github";
import { OAuth1797680000000 } from "./migrations/1797680000000-oauth";
import { IntegrationTriggers1797690000000 } from "./migrations/1797690000000-integration-triggers";
import { GithubHooks1797700000000 } from "./migrations/1797700000000-github-hooks";
import { SubscriptionSource1797710000000 } from "./migrations/1797710000000-subscription-source";
import { GoogleOAuth1797720000000 } from "./migrations/1797720000000-google-oauth";
import { PostgresCredential1797730000000 } from "./migrations/1797730000000-postgres-credential";
import { MysqlCredential1797740000000 } from "./migrations/1797740000000-mysql-credential";
import { MongodbCredential1797750000000 } from "./migrations/1797750000000-mongodb-credential";
import { StreamSubscriptions1797760000000 } from "./migrations/1797760000000-stream-subscriptions";
import { RedisCredential1797770000000 } from "./migrations/1797770000000-redis-credential";
import { RabbitmqCredential1797780000000 } from "./migrations/1797780000000-rabbitmq-credential";
import { KafkaCredential1797790000000 } from "./migrations/1797790000000-kafka-credential";
import { S3Credential1797800000000 } from "./migrations/1797800000000-s3-credential";
import { DiscordCredential1797810000000 } from "./migrations/1797810000000-discord-credential";
import { TelegramCredential1797820000000 } from "./migrations/1797820000000-telegram-credential";
import { NotionCredential1797830000000 } from "./migrations/1797830000000-notion-credential";
import { NotionOAuth1797840000000 } from "./migrations/1797840000000-notion-oauth";
import { MicrosoftOAuth1797850000000 } from "./migrations/1797850000000-microsoft-oauth";
export function databaseOptions() {
  return {
    ...postgresConfig(),
    type: "postgres" as const,
    connectTimeoutMS: 5000,
    installExtensions: false,
    uuidExtension: "pgcrypto" as const,
    entities: [
      UserEntity,
      WorkspaceEntity,
      CredentialEntity,
      WorkflowTriggerEntity,
      TriggerSubscriptionEntity,
      IntegrationEventEntity,
      WorkflowScheduleEntity,
      ScheduleOccurrenceEntity,
      WorkflowTriggerEventEntity,
      WorkspaceMemberEntity,
      WorkflowEntity,
      WorkflowErrorHandlerEntity,
      WorkflowVersionEntity,
      WorkflowNodeEntity,
      WorkflowEdgeEntity,
      WorkflowRunEntity,
      WorkflowRunCallbackEntity,
      WorkflowRunApprovalEntity,
      WorkflowRunTransitionEntity,
      NodeAttemptEntity,
      LoopBatchEntity,
    ],
    synchronize: false,
    migrations: [
      InitialWorkflows1797434000000,
      WorkflowGraph1797438000000,
      RunTransitions1797456000000,
      WorkerLeases1797460000000,
      Playground1797470000000,
      RunRetries1797480000000,
      RunReruns1797490000000,
      CanvasAnnotations1797500000000,
      Credentials1797510000000,
      Webhooks1797520000000,
      Schedules1797530000000,
      LoopBatches1797540000000,
      DurableWait1797550000000,
      ErrorHandlers1797560000000,
      WorkflowOrganization1797570000000,
      RunBreakpoints1797580000000,
      Step1797590000000,
      Templates1797600000000,
      Debug1797610000000,
      NotificationReceipts1797620000000,
      SubWorkflows1797630000000,
      WebhookCallbacks1797640000000,
      HumanApprovals1797650000000,
      Slack1797660000000,
      Github1797670000000,
      OAuth1797680000000,
      IntegrationTriggers1797690000000,
      GithubHooks1797700000000,
      SubscriptionSource1797710000000,
      GoogleOAuth1797720000000,
      PostgresCredential1797730000000,
      MysqlCredential1797740000000,
      MongodbCredential1797750000000,
      StreamSubscriptions1797760000000,
      RedisCredential1797770000000,
      RabbitmqCredential1797780000000,
      KafkaCredential1797790000000,
      S3Credential1797800000000,
      DiscordCredential1797810000000,
      TelegramCredential1797820000000,
      NotionCredential1797830000000,
      NotionOAuth1797840000000,
      MicrosoftOAuth1797850000000,
    ],
    migrationsRun: true,
  };
}
