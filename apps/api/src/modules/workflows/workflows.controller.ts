import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from "@nestjs/common";
import { ApiBody } from "@nestjs/swagger";
import type { SavedPlayground } from "@workflow/contracts";
import { httpTargets } from "@workflow/orchestrator";
import { isUUID } from "class-validator";
import {
  DraftDto,
  OrganizationDto,
  RenameDto,
  SaveDraftDto,
  TemplateDto,
} from "./dto/draft.dto";
import { PublishDto } from "./dto/publish.dto";
import { WorkflowLibraryService } from "./services/workflow-library.service";
import { WorkflowsService } from "./workflows.service";

@Controller("playground")
export class WorkflowsController {
  constructor(
    @Inject(WorkflowLibraryService)
    private readonly library: WorkflowLibraryService,
    @Inject(WorkflowsService) private readonly service: WorkflowsService,
  ) {}
  @Get("dependencies") dependencies() {
    return this.service.dependencies();
  }
  @Get("sub-workflows")
  subWorkflows() {
    return this.service.subWorkflows();
  }
  @Get("templates") templates() {
    return this.service.templates();
  }
  @Get("templates/:id") template(@Param("id", ParseUUIDPipe) id: string) {
    return this.service.template(id);
  }
  @Post("templates/:id/remove") removeTemplate(
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.service.removeTemplate(id);
  }
  @Post("workflows/:id/templates")
  @ApiBody({ type: TemplateDto })
  createTemplate(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: TemplateDto,
  ) {
    return this.service.createTemplate(id, body);
  }
  @Get("http-targets")
  targets() {
    return { targets: httpTargets() };
  }
  @Get("workflows")
  list() {
    return this.service.list();
  }
  @Get("workflows/thumbnails")
  thumbnails(@Query("ids") ids: string) {
    const keys = typeof ids === "string" ? ids.split(",") : [];
    if (!keys.length || keys.length > 12 || !keys.every((key) => isUUID(key))) {
      throw new BadRequestException("Supply one to twelve workflow IDs.");
    }
    return this.service.thumbnails(keys);
  }
  @Get("search") search(@Query() query: unknown) {
    return this.library.search(query);
  }
  @Get("workflows/archived") archived() {
    return this.library.archived();
  }
  @Post("workflows/library") changeLibrary(@Body() body: unknown) {
    return this.library.change(body);
  }
  @Get("workflows/:id")
  load(
    @Param("id", ParseUUIDPipe) workflowId: string,
  ): Promise<SavedPlayground> {
    return this.service.load(workflowId);
  }
  @Get("workflows/:id/deliveries") deliveries(
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.service.deliveries(id);
  }
  @Get("workflows/:id/versions")
  history(@Param("id", ParseUUIDPipe) workflowId: string) {
    return this.service.history(workflowId);
  }
  @Get("workflows/:id/versions/:versionId")
  snapshot(
    @Param("id", ParseUUIDPipe) workflowId: string,
    @Param("versionId", ParseUUIDPipe) versionId: string,
  ) {
    return this.service.snapshot(workflowId, versionId);
  }
  @Post("workflows")
  @ApiBody({ type: DraftDto })
  create(@Body() body: DraftDto) {
    return this.service.create(body);
  }
  @Put("workflows/:id/organization")
  @ApiBody({ type: OrganizationDto })
  organize(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: OrganizationDto,
  ) {
    return this.service.organize(id, body);
  }
  @Put("workflows/:id/name")
  @ApiBody({ type: RenameDto })
  rename(@Param("id", ParseUUIDPipe) id: string, @Body() body: RenameDto) {
    return this.service.rename(id, body.name, body.revision);
  }
  @Put("workflows/:id")
  @ApiBody({ type: SaveDraftDto })
  save(
    @Param("id", ParseUUIDPipe) workflowId: string,
    @Body() body: SaveDraftDto,
  ) {
    return this.service.save(workflowId, body);
  }
  @Post("workflows/:id/publish")
  @ApiBody({ type: PublishDto })
  publish(
    @Param("id", ParseUUIDPipe) workflowId: string,
    @Body() body: PublishDto,
  ) {
    return this.service.publish(workflowId, body.revision);
  }
}
