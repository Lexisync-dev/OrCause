import { Module } from "@nestjs/common";
import { NotificationsController } from "./notifications.controller";
import { NotificationService } from "./notifications.service";
import { WorkflowDraftService } from "./services/workflow-draft.service";
import { WorkflowPublicationService } from "./services/workflow-publication.service";
import { WorkflowsController } from "./workflows.controller";
import { WorkflowsService } from "./workflows.service";
@Module({
  controllers: [WorkflowsController, NotificationsController],
  providers: [
    NotificationService,
    WorkflowsService,
    WorkflowDraftService,
    WorkflowPublicationService,
  ],
})
export class WorkflowsModule {}
