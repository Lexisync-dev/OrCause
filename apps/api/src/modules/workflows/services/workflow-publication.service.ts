import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
} from "@nestjs/common";
import { isGoogleAction, supportsGoogleAction } from "@workflow/contracts";
import {
  CredentialEntity,
  checkSubWorkflows,
  findWorkflow,
  readGraph,
  WorkflowVersionEntity,
} from "@workflow/database";
import { integrationTarget, isHttpKind } from "@workflow/nodes";
import { httpTargets } from "@workflow/orchestrator";
import { requireWebhookCredential } from "@workflow/triggers";
import { DataSource, IsNull } from "typeorm";
import { getCurrentWorkflowVersion } from "../queries/workflow-version.query";
import { mapWorkflowVersion } from "../workflow.mapper";
import { validateGraph } from "../workflow.validation";

@Injectable()
export class WorkflowPublicationService {
  constructor(@Inject(DataSource) private readonly dataSource: DataSource) {}
  publish(workflowId: string, revision: number) {
    return this.dataSource.transaction(async (manager) => {
      const { workflow, version } = await getCurrentWorkflowVersion(
        manager,
        workflowId,
        { revision },
      );
      if (version.publishedAt)
        throw new ConflictException("Already published.");
      const graph = await readGraph(manager, version.id);
      validateGraph(graph);
      const issue = await checkSubWorkflows(
        manager,
        workflow.workspaceId,
        workflow.id,
        graph.nodes
          .filter((n) => n.kind === "subWorkflow")
          .map((n) => n.config.versionId),
      );
      if (issue) throw new BadRequestException(issue);
      const source = graph.nodes.find((n) => n.kind === "errorTrigger")?.config
        .sourceWorkflowId;
      if (
        source &&
        (source === workflowId || !(await findWorkflow(manager, source, false)))
      )
        throw new BadRequestException(
          "Choose another workflow as the failure source.",
        );
      const secrets = new Set(
        graph.nodes
          .filter((n) => n.kind === "webhook" || n.kind === "waitForWebhook")
          .map((n) => n.config.credentialId),
      );
      for (const credentialId of secrets)
        await requireWebhookCredential(
          manager,
          workflow.workspaceId,
          credentialId,
        );
      for (const node of graph.nodes)
        if (
          (node.kind === "github" ||
            node.kind === "githubTrigger" ||
            node.kind === "slackSend") &&
          (!process.env.WORKFLOW_CREDENTIAL_KEYS ||
            !(await manager.existsBy(CredentialEntity, {
              id: node.config.credentialId,
              workspaceId: workflow.workspaceId,
              kind:
                node.kind === "github" || node.kind === "githubTrigger"
                  ? "githubPat"
                  : "slackBot",
              revokedAt: IsNull(),
            })))
        )
          throw new BadRequestException(
            node.kind === "github" || node.kind === "githubTrigger"
              ? "Choose an active GitHub credential."
              : "Choose an active Slack bot credential.",
          );
      for (const node of graph.nodes) {
        if (
          (node.kind === "redis" ||
            node.kind === "mongodb" ||
            node.kind === "redisTrigger" ||
            node.kind === "mongodbTrigger" ||
            node.kind === "mysql" ||
            node.kind === "mysqlTrigger" ||
            node.kind === "postgres" ||
            node.kind === "postgresTrigger") &&
          (!process.env.WORKFLOW_CREDENTIAL_KEYS ||
            !(await manager.findOneBy(CredentialEntity, {
              workspaceId: workflow.workspaceId,
              id: node.config.credentialId,
              kind:
                node.kind === "redis"
                  ? "redis"
                  : node.kind === "redisTrigger"
                    ? "redis"
                    : node.kind === "mongodb" || node.kind === "mongodbTrigger"
                      ? "mongodb"
                      : node.kind === "mysql" || node.kind === "mysqlTrigger"
                        ? "mysql"
                        : "postgres",
              revokedAt: IsNull(),
            })))
        )
          throw new BadRequestException(
            node.kind === "redis"
              ? "Choose an active Redis connection."
              : node.kind === "mysql" || node.kind === "mysqlTrigger"
                ? "Choose an active MySQL connection."
                : node.kind === "redisTrigger"
                  ? "Choose an active Redis connection."
                  : node.kind === "mongodb" || node.kind === "mongodbTrigger"
                    ? "Choose an active MongoDB connection."
                    : "Choose an active PostgreSQL connection.",
          );
        if (!isGoogleAction(node.kind)) continue;
        const grant = await manager.findOneBy(CredentialEntity, {
          workspaceId: workflow.workspaceId,
          id: node.config.credentialId,
          kind: "googleOAuth",
          revokedAt: IsNull(),
        });
        if (
          !process.env.WORKFLOW_CREDENTIAL_KEYS ||
          !grant ||
          !supportsGoogleAction(
            { kind: grant.kind, oauth: grant.oauth ?? undefined },
            node.kind,
          )
        )
          throw new BadRequestException(
            "Choose a Google connection with the required permission.",
          );
      }
      const requests = graph.nodes.filter((node) => isHttpKind(node.kind));
      if (requests.length) {
        const targets = httpTargets();
        for (const node of requests) {
          const target =
            isHttpKind(node.kind) &&
            integrationTarget(node.kind, targets, node.config);
          if (!target)
            throw new BadRequestException(
              "Choose an approved HTTP method, endpoint and credential.",
            );
          if (
            target.kind &&
            (!process.env.WORKFLOW_CREDENTIAL_KEYS ||
              !(await manager.existsBy(CredentialEntity, {
                workspaceId: workflow.workspaceId,
                id: target.credentialId,
                kind: target.kind,
                revokedAt: IsNull(),
              })))
          )
            throw new BadRequestException(
              "The selected HTTP credential is unavailable.",
            );
        }
      }
      await manager.update(WorkflowVersionEntity, version.id, {
        publishedAt: () => "clock_timestamp()",
      });
      workflow.updatedAt = new Date();
      workflow.revision++;
      await manager.save(workflow);
      return { ...mapWorkflowVersion(workflow, version), published: true };
    });
  }
}
