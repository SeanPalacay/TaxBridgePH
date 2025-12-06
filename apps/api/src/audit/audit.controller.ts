import {
  Controller,
  Get,
  Post,
  Query,
  Param,
  Body,
  UseGuards,
  Request,
  ForbiddenException,
} from "@nestjs/common";
import { ApiTags, ApiOperation, ApiBearerAuth } from "@nestjs/swagger";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { AdminGuard } from "../auth/guards/admin.guard";
import { AuditService } from "./audit.service";
import { ArchiveService } from "./archive.service";

@ApiTags("audit")
@Controller("audit-logs")
@UseGuards(JwtAuthGuard, AdminGuard)
@ApiBearerAuth("bearer")
export class AuditController {
  constructor(
    private readonly auditService: AuditService,
    private readonly archiveService: ArchiveService,
  ) {}

  @Get()
  @ApiOperation({ summary: "Get audit logs (Tenant Admin only)" })
  async getAuditLogs(
    @Request() req: any,
    @Query("action") action?: string,
    @Query("invoiceId") invoiceId?: string,
    @Query("dateFrom") dateFrom?: string,
    @Query("dateTo") dateTo?: string,
    @Query("page") page?: string,
    @Query("limit") limit?: string,
  ) {
    const tenantId = req.user?.userId || "default";
    const pageNum = page ? parseInt(page, 10) : 1;
    const limitNum = limit ? parseInt(limit, 10) : 100;
    const offset = (pageNum - 1) * limitNum;

    return this.auditService.getAuditLogs(tenantId, {
      action,
      invoiceId,
      dateFrom: dateFrom ? new Date(dateFrom) : undefined,
      dateTo: dateTo ? new Date(dateTo) : undefined,
      limit: limitNum,
      offset,
    });
  }

  @Get("export")
  @ApiOperation({ summary: "Export audit report as PDF (Tenant Admin only)" })
  async exportAuditReport(
    @Request() req: any,
    @Query("action") action?: string,
    @Query("dateFrom") dateFrom?: string,
    @Query("dateTo") dateTo?: string,
  ) {
    const tenantId = req.user?.userId || "default";
    return this.auditService.exportAuditReport(tenantId, {
      action,
      dateFrom: dateFrom ? new Date(dateFrom) : undefined,
      dateTo: dateTo ? new Date(dateTo) : undefined,
    });
  }
}

@ApiTags("archive")
@Controller("archive")
@UseGuards(JwtAuthGuard, AdminGuard)
@ApiBearerAuth("bearer")
export class ArchiveController {
  constructor(private readonly archiveService: ArchiveService) {}

  @Post("request")
  @ApiOperation({ summary: "Request archive restoration from S3 Glacier" })
  async requestArchive(
    @Request() req: any,
    @Body() body: { year: string; quarter?: string },
  ) {
    const tenantId = req.user?.userId || "default";
    const userId = req.user?.userId || "unknown";
    return this.archiveService.requestArchive(
      tenantId,
      body.year,
      userId,
      body.quarter,
    );
  }

  @Get("status/:requestId")
  @ApiOperation({ summary: "Get archive restoration status" })
  async getArchiveStatus(
    @Request() req: any,
    @Param("requestId") requestId: string,
  ) {
    const tenantId = req.user?.userId || "default";
    return this.archiveService.getArchiveStatus(requestId, tenantId);
  }

  @Get("requests")
  @ApiOperation({ summary: "Get all archive requests for tenant" })
  async getArchiveRequests(@Request() req: any) {
    const tenantId = req.user?.userId || "default";
    return this.archiveService.getArchiveRequests(tenantId);
  }
}

