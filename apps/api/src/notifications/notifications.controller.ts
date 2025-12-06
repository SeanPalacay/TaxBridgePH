import {
  Controller,
  Get,
  Post,
  Param,
  UseGuards,
  Query,
} from "@nestjs/common";
import { ApiTags, ApiOperation, ApiBearerAuth } from "@nestjs/swagger";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { CurrentUser, CurrentUserPayload } from "../auth/decorators/current-user.decorator";
import { NotificationsService } from "./notifications.service";

@ApiTags("Notifications")
@ApiBearerAuth()
@Controller("notifications")
@UseGuards(JwtAuthGuard)
export class NotificationsController {
  constructor(private notificationsService: NotificationsService) {}

  @Get()
  @ApiOperation({ summary: "Get user notifications" })
  async getNotifications(
    @CurrentUser() user: CurrentUserPayload,
    @Query("limit") limit?: string,
  ) {
    const notifications = await this.notificationsService.getUserNotifications(
      user.userId,
      limit ? parseInt(limit, 10) : 20,
    );

    return {
      notifications,
      total: notifications.length,
    };
  }

  @Get("unread-count")
  @ApiOperation({ summary: "Get unread notification count" })
  async getUnreadCount(@CurrentUser() user: CurrentUserPayload) {
    const count = await this.notificationsService.getUnreadCount(user.userId);
    return { count };
  }

  @Post(":id/read")
  @ApiOperation({ summary: "Mark notification as read" })
  async markAsRead(
    @CurrentUser() user: CurrentUserPayload,
    @Param("id") notificationId: string,
  ) {
    await this.notificationsService.markAsRead(notificationId, user.userId);
    return { success: true };
  }

  @Post("read-all")
  @ApiOperation({ summary: "Mark all notifications as read" })
  async markAllAsRead(@CurrentUser() user: CurrentUserPayload) {
    await this.notificationsService.markAllAsRead(user.userId);
    return { success: true };
  }
}

