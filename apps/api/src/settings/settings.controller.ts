import {
  Controller,
  Get,
  Patch,
  Body,
  UseGuards,
  Request,
} from "@nestjs/common";
import { ApiTags, ApiOperation, ApiBearerAuth } from "@nestjs/swagger";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { AdminGuard } from "../auth/guards/admin.guard";
import { SettingsService } from "./settings.service";

@ApiTags("settings")
@Controller("settings")
@UseGuards(JwtAuthGuard)
@ApiBearerAuth("bearer")
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get("notifications")
  @ApiOperation({ summary: "Get user notification settings" })
  async getNotificationSettings(@Request() req: any) {
    const userId = req.user?.userId || "unknown";
    const tenantId = req.user?.userId || "default"; // Extract from JWT metadata
    return this.settingsService.getUserSettings(userId, tenantId);
  }

  @Patch("notifications")
  @ApiOperation({ summary: "Update user notification settings" })
  async updateNotificationSettings(
    @Request() req: any,
    @Body()
    body: {
      notifyDeadlineWarning?: boolean;
      notifyTransmissionFailure?: boolean;
      notifyKeyExpiry?: boolean;
      notificationChannels?: string[];
    },
  ) {
    const userId = req.user?.userId || "unknown";
    return this.settingsService.updateUserSettings(userId, body);
  }

  @Patch("language")
  @ApiOperation({ summary: "Update user language preference" })
  async updateLanguage(
    @Request() req: any,
    @Body() body: { language: string },
  ) {
    const userId = req.user?.userId || "unknown";
    return this.settingsService.updateUserSettings(userId, {
      language: body.language,
    });
  }

  @Get("tenant")
  @UseGuards(AdminGuard)
  @ApiOperation({ summary: "Get tenant settings (Tenant Admin only)" })
  async getTenantSettings(@Request() req: any) {
    const tenantId = req.user?.userId || "default";
    return this.settingsService.getTenantSettings(tenantId);
  }

  @Patch("tenant")
  @UseGuards(AdminGuard)
  @ApiOperation({ summary: "Update tenant settings (Tenant Admin only)" })
  async updateTenantSettings(
    @Request() req: any,
    @Body()
    body: {
      defaultBranchCode?: string;
      defaultTaxCode?: string;
      bulkmqConcurrencyLimit?: number;
      birApiEndpoint?: string;
      birApiKey?: string;
      birSandboxMode?: boolean;
      settings?: Record<string, any>;
    },
  ) {
    const tenantId = req.user?.userId || "default";
    return this.settingsService.updateTenantSettings(tenantId, body);
  }
}


