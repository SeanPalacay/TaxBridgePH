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
import { TenantsService } from "./tenants.service";

@ApiTags("Tenants")
@ApiBearerAuth()
@Controller("tenants")
@UseGuards(JwtAuthGuard)
export class TenantsController {
  constructor(private tenantsService: TenantsService) {}

  @Get("profile")
  @ApiOperation({ summary: "Get current tenant profile" })
  async getTenantProfile(@Request() req: any) {
    const tenantId = req.user?.userId || "default";
    return this.tenantsService.getTenantProfile(tenantId);
  }

  @Patch("profile")
  @UseGuards(AdminGuard)
  @ApiOperation({ summary: "Update tenant profile (Admin only)" })
  async updateTenantProfile(
    @Request() req: any,
    @Body()
    body: {
      registeredName?: string;
      contactEmail?: string;
      contactPhone?: string;
      address?: string;
    },
  ) {
    const tenantId = req.user?.userId || "default";
    return this.tenantsService.updateTenantProfile(tenantId, body);
  }
}

