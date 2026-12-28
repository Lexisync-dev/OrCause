import {
  BadRequestException,
  Body,
  Controller,
  DefaultValuePipe,
  Get,
  Inject,
  ParseBoolPipe,
  ParseIntPipe,
  Post,
  Query,
} from "@nestjs/common";
import type { NoticeAction } from "@workflow/contracts";
import { NotificationService } from "./notifications.service";
@Controller("playground/notifications")
export class NotificationsController {
  constructor(
    @Inject(NotificationService) private readonly service: NotificationService,
  ) {}
  @Get() list(
    @Query("page", new DefaultValuePipe(0), ParseIntPipe) page: number,
    @Query("only", new DefaultValuePipe(false), ParseBoolPipe) only: boolean,
  ) {
    if (page < 0 || page > 1000000)
      throw new BadRequestException("Invalid page");
    return this.service.feed(page, only);
  }
  @Post() change(@Body() body: { action: NoticeAction; id?: string }) {
    if (
      !["read", "unread", "dismiss", "all"].includes(body?.action) ||
      (body.action !== "all" &&
        (typeof body.id !== "string" || !body.id || body.id.length > 1024))
    )
      throw new BadRequestException("Invalid notification action");
    return this.service.change(body.action, body.id);
  }
}
