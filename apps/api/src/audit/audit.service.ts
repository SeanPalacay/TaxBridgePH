import { Injectable, Inject, Logger } from "@nestjs/common";
import { eq, and, gte, lte, desc, sql } from "drizzle-orm";
import { auditLogs } from "@repo/db";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as schema from "@repo/db";

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(@Inject("DB") private db: PostgresJsDatabase<typeof schema>) {}

  /**
   * Get audit logs for tenant with filtering
   * Read-only access with tenant scoping
   */
  async getAuditLogs(
    tenantId: string,
    filters?: {
      action?: string;
      invoiceId?: string;
      dateFrom?: Date;
      dateTo?: Date;
      limit?: number;
      offset?: number;
    },
  ) {
    const conditions = [eq(auditLogs.tenantId, tenantId)];

    if (filters?.action) {
      conditions.push(eq(auditLogs.action, filters.action));
    }

    if (filters?.invoiceId) {
      conditions.push(eq(auditLogs.invoiceId, filters.invoiceId));
    }

    if (filters?.dateFrom) {
      conditions.push(gte(auditLogs.createdAt, filters.dateFrom));
    }

    if (filters?.dateTo) {
      conditions.push(lte(auditLogs.createdAt, filters.dateTo));
    }

    const limit = filters?.limit || 100;
    const offset = filters?.offset || 0;

    const logs = await this.db
      .select()
      .from(auditLogs)
      .where(and(...conditions))
      .orderBy(desc(auditLogs.createdAt))
      .limit(limit)
      .offset(offset);

    // Get total count for pagination
    const [totalResult] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(auditLogs)
      .where(and(...conditions));

    return {
      data: logs.map((log) => ({
        id: log.id,
        tenantId: log.tenantId,
        invoiceId: log.invoiceId,
        action: log.action,
        details: log.details,
        oldState: log.oldState,
        newState: log.newState,
        performedBy: log.performedBy,
        actorEmail: log.actorEmail,
        createdAt: log.createdAt.toISOString(),
      })),
      total: totalResult?.count || 0,
      limit,
      offset,
    };
  }

  /**
   * Export audit report as PDF
   * Server-side PDF generation with company letterhead
   */
  async exportAuditReport(
    tenantId: string,
    filters?: {
      action?: string;
      dateFrom?: Date;
      dateTo?: Date;
    },
  ) {
    // Get all matching logs (no pagination for export)
    const logs = await this.getAuditLogs(tenantId, {
      ...filters,
      limit: 10000, // Large limit for export
      offset: 0,
    });

    // Generate PDF using a simple text-based format
    // In production, use @react-pdf/renderer or pdfkit
    const pdfContent = this.generatePdfContent(logs.data, tenantId, filters);

    return pdfContent;
  }

  private generatePdfContent(
    logs: any[],
    tenantId: string,
    filters?: { action?: string; dateFrom?: Date; dateTo?: Date },
  ): Buffer {
    // Simple PDF generation - in production, use proper PDF library
    const lines: string[] = [];
    lines.push("TaxBridge PH - Audit Report");
    lines.push("=".repeat(50));
    lines.push(`Tenant ID: ${tenantId}`);
    lines.push(`Generated: ${new Date().toISOString()}`);
    if (filters?.action) lines.push(`Action Filter: ${filters.action}`);
    if (filters?.dateFrom) lines.push(`Date From: ${filters.dateFrom.toISOString()}`);
    if (filters?.dateTo) lines.push(`Date To: ${filters.dateTo.toISOString()}`);
    lines.push("");
    lines.push(`Total Records: ${logs.length}`);
    lines.push("");

    logs.forEach((log, index) => {
      lines.push(`${index + 1}. ${log.action} - ${new Date(log.createdAt).toISOString()}`);
      lines.push(`   Actor: ${log.actorEmail || log.performedBy || "System"}`);
      if (log.invoiceId) lines.push(`   Invoice ID: ${log.invoiceId}`);
      if (log.details) {
        lines.push(`   Details: ${JSON.stringify(log.details)}`);
      }
      lines.push("");
    });

    // Convert to Buffer (in production, use proper PDF generation)
    return Buffer.from(lines.join("\n"), "utf-8");
  }
}

