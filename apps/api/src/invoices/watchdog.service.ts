import { Injectable, Inject, Logger } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";
import { InjectQueue } from "@nestjs/bullmq";
import { Queue } from "bullmq";
import { invoices, auditLogs, tenants, users, notifications } from "@repo/db";
import { eq, and, lt, gte, inArray } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as schema from "@repo/db";
import type { BirTransmissionJobData } from "./processors/bir-transmission.processor";

/**
 * Invoice Deadline Watchdog Service
 * 
 * Monitors invoices approaching the BIR 72-hour transmission deadline.
 * Per TOR Section 2.3: "3-Day Watchdog Service - Hourly cron job identifying 
 * signed invoices exceeding 48-hour threshold; triggers immediate transmission 
 * with admin alerts"
 * 
 * Features:
 * - Hourly check for invoices aged 48-72 hours (warning zone)
 * - Immediate alert for invoices exceeding 72 hours (critical)
 * - Auto-enqueue to bir-transmission queue
 * - Admin notifications via email and in-app
 */
@Injectable()
export class WatchdogService {
  private readonly logger = new Logger(WatchdogService.name);

  constructor(
    @Inject("DB") private db: PostgresJsDatabase<typeof schema>,
    @InjectQueue("bir-transmission") private transmissionQueue: Queue,
    @InjectQueue("email-notifications") private emailQueue: Queue,
  ) {}

  /**
   * Main watchdog cron job - runs every hour
   * Per TOR: "Hourly cron job identifying signed invoices exceeding 48-hour threshold"
   */
  @Cron(CronExpression.EVERY_HOUR)
  async checkDeadlines() {
    this.logger.log("Running deadline watchdog check...");

    try {
      const now = new Date();
      const hours48 = new Date(now.getTime() - 48 * 60 * 60 * 1000);
      const hours72 = new Date(now.getTime() - 72 * 60 * 60 * 1000);

      // 1. Find invoices in warning zone (48-72 hours old)
      const warningInvoices = await this.db
        .select({
          id: invoices.id,
          tenantId: invoices.tenantId,
          invoiceNumber: invoices.invoiceNumber,
          issueDate: invoices.issueDate,
        })
        .from(invoices)
        .where(
          and(
            eq(invoices.status, "SIGNED"),
            lt(invoices.issueDate, hours48),
            gte(invoices.issueDate, hours72),
          ),
        );

      // 2. Find invoices in critical zone (>72 hours old)
      const criticalInvoices = await this.db
        .select({
          id: invoices.id,
          tenantId: invoices.tenantId,
          invoiceNumber: invoices.invoiceNumber,
          issueDate: invoices.issueDate,
        })
        .from(invoices)
        .where(
          and(
            eq(invoices.status, "SIGNED"),
            lt(invoices.issueDate, hours72),
          ),
        );

      this.logger.log(
        `Found ${warningInvoices.length} warning (48-72h) and ${criticalInvoices.length} critical (>72h) invoices`
      );

      // 3. Process warning invoices - send alerts and queue for transmission
      if (warningInvoices.length > 0) {
        await this.processWarningInvoices(warningInvoices);
      }

      // 4. Process critical invoices - urgent alerts and immediate queue
      if (criticalInvoices.length > 0) {
        await this.processCriticalInvoices(criticalInvoices);
      }

      // 5. Log audit entry for watchdog run
      await this.logWatchdogRun(warningInvoices.length, criticalInvoices.length);

    } catch (error) {
      this.logger.error(`Watchdog check failed: ${error.message}`, error.stack);
    }
  }

  /**
   * Process invoices in warning zone (48-72 hours)
   * Queue for transmission with normal priority
   */
  private async processWarningInvoices(
    invoiceList: Array<{
      id: string;
      tenantId: string;
      invoiceNumber: string;
      issueDate: Date;
    }>,
  ) {
    // Group by tenant for batch notifications
    const byTenant = this.groupByTenant(invoiceList);

    for (const [tenantId, tenantInvoices] of Object.entries(byTenant)) {
      // Queue each invoice for transmission
      for (const invoice of tenantInvoices) {
        const jobData: BirTransmissionJobData = {
          invoiceId: invoice.id,
          tenantId: invoice.tenantId,
          priority: "normal",
        };

        await this.transmissionQueue.add("transmit-invoice", jobData, {
          priority: 5, // Normal priority
          attempts: 3,
          backoff: {
            type: "exponential",
            delay: 2000,
          },
        });

        // Update invoice status to QUEUED
        await this.db
          .update(invoices)
          .set({
            status: "QUEUED",
            updatedAt: new Date(),
          })
          .where(eq(invoices.id, invoice.id));
      }

      // Send batch notification to tenant admins
      await this.sendWarningNotification(tenantId, tenantInvoices);
    }
  }

  /**
   * Process invoices in critical zone (>72 hours)
   * Queue for transmission with urgent priority
   */
  private async processCriticalInvoices(
    invoiceList: Array<{
      id: string;
      tenantId: string;
      invoiceNumber: string;
      issueDate: Date;
    }>,
  ) {
    const byTenant = this.groupByTenant(invoiceList);

    for (const [tenantId, tenantInvoices] of Object.entries(byTenant)) {
      // Queue each invoice for URGENT transmission
      for (const invoice of tenantInvoices) {
        const jobData: BirTransmissionJobData = {
          invoiceId: invoice.id,
          tenantId: invoice.tenantId,
          priority: "urgent",
        };

        await this.transmissionQueue.add("transmit-invoice", jobData, {
          priority: 1, // Highest priority
          attempts: 5, // More retries for critical
          backoff: {
            type: "exponential",
            delay: 1000,
          },
        });

        // Update invoice status
        await this.db
          .update(invoices)
          .set({
            status: "QUEUED",
            updatedAt: new Date(),
          })
          .where(eq(invoices.id, invoice.id));
      }

      // Send URGENT notification to tenant admins
      await this.sendCriticalNotification(tenantId, tenantInvoices);
    }
  }

  /**
   * Send warning notification (48-72h threshold)
   */
  private async sendWarningNotification(
    tenantId: string,
    invoiceList: Array<{ id: string; invoiceNumber: string; issueDate: Date }>,
  ) {
    // Get admin users for this tenant
    const adminUsers = await this.db
      .select()
      .from(users)
      .where(
        and(
          eq(users.tenantId, tenantId),
          eq(users.role, "admin"),
        ),
      );

    for (const admin of adminUsers) {
      // Create in-app notification
      await this.db.insert(notifications).values({
        tenantId,
        userId: admin.id,
        type: "deadline_warning",
        title: "Invoices Approaching Deadline",
        message: `${invoiceList.length} invoice(s) are approaching the 72-hour transmission deadline. They have been automatically queued for transmission.`,
        actionUrl: "/dashboard?preset=needs-attention",
        actionLabel: "View Invoices",
        metadata: {
          invoiceCount: invoiceList.length,
          invoiceIds: invoiceList.map(i => i.id),
          severity: "warning",
        },
      });

      // Queue email notification
      await this.emailQueue.add("send-email", {
        type: "deadline_warning",
        to: admin.email,
        data: {
          invoiceCount: invoiceList.length,
          invoices: invoiceList.map(i => ({
            number: i.invoiceNumber,
            issueDate: i.issueDate.toISOString(),
            hoursOld: Math.round((Date.now() - i.issueDate.getTime()) / (1000 * 60 * 60)),
          })),
          dashboardUrl: "/dashboard?preset=needs-attention",
        },
      });
    }
  }

  /**
   * Send critical notification (>72h - OVERDUE)
   */
  private async sendCriticalNotification(
    tenantId: string,
    invoiceList: Array<{ id: string; invoiceNumber: string; issueDate: Date }>,
  ) {
    const adminUsers = await this.db
      .select()
      .from(users)
      .where(
        and(
          eq(users.tenantId, tenantId),
          eq(users.role, "admin"),
        ),
      );

    for (const admin of adminUsers) {
      // Create URGENT in-app notification
      await this.db.insert(notifications).values({
        tenantId,
        userId: admin.id,
        type: "deadline_critical",
        title: "URGENT: Invoices Past Deadline!",
        message: `${invoiceList.length} invoice(s) have exceeded the 72-hour BIR deadline! Immediate action required to avoid penalties.`,
        actionUrl: "/dashboard?preset=needs-attention",
        actionLabel: "View Overdue Invoices",
        metadata: {
          invoiceCount: invoiceList.length,
          invoiceIds: invoiceList.map(i => i.id),
          severity: "critical",
        },
      });

      // Queue URGENT email notification
      await this.emailQueue.add("send-email", {
        type: "deadline_critical",
        to: admin.email,
        priority: "high",
        data: {
          invoiceCount: invoiceList.length,
          invoices: invoiceList.map(i => ({
            number: i.invoiceNumber,
            issueDate: i.issueDate.toISOString(),
            hoursOld: Math.round((Date.now() - i.issueDate.getTime()) / (1000 * 60 * 60)),
          })),
          dashboardUrl: "/dashboard?preset=needs-attention",
        },
      }, {
        priority: 1, // Highest priority for email
      });
    }
  }

  /**
   * Log watchdog run to audit trail
   */
  private async logWatchdogRun(warningCount: number, criticalCount: number) {
    // Get all affected tenant IDs for logging
    const tenantIds = await this.db
      .selectDistinct({ tenantId: tenants.id })
      .from(tenants);

    // Log for system audit (use first tenant or create system log)
    if (tenantIds.length > 0) {
      await this.db.insert(auditLogs).values({
        tenantId: tenantIds[0].tenantId,
        action: "watchdog_run",
        actionType: "system",
        details: {
          warningCount,
          criticalCount,
          totalProcessed: warningCount + criticalCount,
          runAt: new Date().toISOString(),
        },
      });
    }
  }

  /**
   * Group invoices by tenant ID
   */
  private groupByTenant<T extends { tenantId: string }>(
    items: T[],
  ): Record<string, T[]> {
    return items.reduce((acc, item) => {
      if (!acc[item.tenantId]) {
        acc[item.tenantId] = [];
      }
      acc[item.tenantId].push(item);
      return acc;
    }, {} as Record<string, T[]>);
  }

  /**
   * Manual trigger for testing
   */
  async runManualCheck() {
    this.logger.log("Running manual watchdog check...");
    await this.checkDeadlines();
    return { success: true, message: "Watchdog check completed" };
  }

  /**
   * Get current deadline statistics
   */
  async getDeadlineStats() {
    const now = new Date();
    const hours48 = new Date(now.getTime() - 48 * 60 * 60 * 1000);
    const hours72 = new Date(now.getTime() - 72 * 60 * 60 * 1000);

    const [safeCount] = await this.db
      .select({ count: schema.sql<number>`count(*)::int` })
      .from(invoices)
      .where(
        and(
          eq(invoices.status, "SIGNED"),
          gte(invoices.issueDate, hours48),
        ),
      );

    const [warningCount] = await this.db
      .select({ count: schema.sql<number>`count(*)::int` })
      .from(invoices)
      .where(
        and(
          eq(invoices.status, "SIGNED"),
          lt(invoices.issueDate, hours48),
          gte(invoices.issueDate, hours72),
        ),
      );

    const [criticalCount] = await this.db
      .select({ count: schema.sql<number>`count(*)::int` })
      .from(invoices)
      .where(
        and(
          eq(invoices.status, "SIGNED"),
          lt(invoices.issueDate, hours72),
        ),
      );

    return {
      safe: safeCount?.count || 0,
      warning: warningCount?.count || 0,
      critical: criticalCount?.count || 0,
      lastCheck: new Date().toISOString(),
    };
  }
}

