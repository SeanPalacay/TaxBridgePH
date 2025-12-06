import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  UseGuards,
  Request,
} from "@nestjs/common";
import { ApiTags, ApiOperation, ApiBearerAuth } from "@nestjs/swagger";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { AdminGuard } from "../auth/guards/admin.guard";
import { ApiKeysService } from "./api-keys.service";

@ApiTags("API Keys")
@ApiBearerAuth()
@Controller("api-keys")
@UseGuards(JwtAuthGuard, AdminGuard)
export class ApiKeysController {
  constructor(private apiKeysService: ApiKeysService) {}

  @Get()
  @ApiOperation({ summary: "Get all API keys for tenant" })
  async getApiKeys(@Request() req: any) {
    const tenantId = req.user?.userId || "default";
    return this.apiKeysService.getApiKeys(tenantId);
  }

  @Post()
  @ApiOperation({ summary: "Generate a new API key" })
  async createApiKey(
    @Request() req: any,
    @Body()
    body: {
      name: string;
      permissions?: string[];
      expiresInDays?: number;
      rateLimit?: string;
    },
  ) {
    const tenantId = req.user?.userId || "default";
    const userId = req.user?.userId || "unknown";

    const expiresAt = body.expiresInDays
      ? new Date(Date.now() + body.expiresInDays * 24 * 60 * 60 * 1000)
      : undefined;

    return this.apiKeysService.createApiKey(tenantId, userId, {
      name: body.name,
      permissions: body.permissions,
      expiresAt,
      rateLimit: body.rateLimit,
    });
  }

  @Patch(":id")
  @ApiOperation({ summary: "Update API key settings" })
  async updateApiKey(
    @Param("id") keyId: string,
    @Request() req: any,
    @Body()
    body: {
      name?: string;
      permissions?: string[];
      rateLimit?: string;
    },
  ) {
    const tenantId = req.user?.userId || "default";
    return this.apiKeysService.updateApiKey(keyId, tenantId, body);
  }

  @Delete(":id")
  @ApiOperation({ summary: "Revoke an API key" })
  async revokeApiKey(@Param("id") keyId: string, @Request() req: any) {
    const tenantId = req.user?.userId || "default";
    await this.apiKeysService.revokeApiKey(keyId, tenantId);
    return { success: true, message: "API key revoked" };
  }
}

