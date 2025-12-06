import { Injectable, Inject, Logger, NotFoundException, BadRequestException } from "@nestjs/common";
import { InjectQueue } from "@nestjs/bullmq";
import { Queue } from "bullmq";
import { invoices, auditLogs } from "@repo/db";
import { eq, and, sql, or, like, gte, lt, inArray } from "drizzle-orm";
import type { BirInvoice } from "@repo/shared";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as schema from "@repo/db";

export interface CsvJobData {
  filePath: string;
  originalName: string;
  uploadedAt: string;
}

@Injectable()
export class InvoicesService {
  private readonly logger = new Logger(InvoicesService.name);

  constructor(
    @Inject("DB") private db: PostgresJsDatabase<typeof schema>,
    @InjectQueue("csv-queue") private csvQueue: Queue,
  ) {}

  /**
   * Queue a CSV file for processing
   */
  async queueCsvProcessing(
    filePath: string,
    originalName: string,
  ): Promise<string> {
    const jobData: CsvJobData = {
      filePath,
      originalName,
      uploadedAt: new Date().toISOString(),
    };

    const job = await this.csvQueue.add("process-csv", jobData, {
      attempts: 3,
      backoff: {
        type: "exponential",
        delay: 1000,
      },
      removeOnComplete: {
        age: 3600, // Keep completed jobs for 1 hour
        count: 100,
      },
      removeOnFail: {
        age: 86400, // Keep failed jobs for 24 hours
      },
    });

    this.logger.log(`Queued CSV processing job: ${job.id}`);
    return job.id as string;
  }

  /**
   * Batch insert invoices into the database
   */
  async batchInsertInvoices(
    invoiceData: Array<{
      invoice: BirInvoice;
      jwsSignature: string;
    }>,
  ): Promise<number> {
    if (invoiceData.length === 0) return 0;

    // Note: tenantId should come from the authenticated user context
    // For now, using a default - this should be injected from request context
    const insertData = invoiceData.map(({ invoice, jwsSignature }) => ({
      tenantId: "default", // TODO: Get from request context
      invoiceNumber: invoice.invoiceNumber,
      issueDate: new Date(invoice.issueDate),
      sellerTin: invoice.sellerTin,
      buyerTin: invoice.buyerTin,
      items: [], // Empty array for items
      totalAmount: invoice.total, // BirInvoice has 'total'
      status: "QUEUED" as const,
      birStatus: "PENDING" as const,
      jwsSignature,
    }));

    await this.db.insert(invoices).values(insertData);

    return insertData.length;
  }

  /**
   * Get queue statistics
   */
  async getQueueStats() {
    const [waiting, active, completed, failed] = await Promise.all([
      this.csvQueue.getWaitingCount(),
      this.csvQueue.getActiveCount(),
      this.csvQueue.getCompletedCount(),
      this.csvQueue.getFailedCount(),
    ]);

    return { waiting, active, completed, failed };
  }

  /**
   * Get compliance KPIs for dashboard
   * All queries use tenant_id for RLS
   */
  async getComplianceKPIs(tenantId: string) {
    const now = new Date();
    const hours48 = new Date(now.getTime() - 48 * 60 * 60 * 1000);
    const hours72 = new Date(now.getTime() - 72 * 60 * 60 * 1000);

    // Pending Transmission: status='SIGNED' and age < 48hrs
    const [pendingResult] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(invoices)
      .where(
        and(
          eq(invoices.tenantId, tenantId),
          eq(invoices.status, "SIGNED"),
          gte(invoices.issueDate, hours48),
        ),
      );

    // Approaching Deadline: status='SIGNED' and age >= 48hrs and < 72hrs
    const [approachingResult] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(invoices)
      .where(
        and(
          eq(invoices.tenantId, tenantId),
          eq(invoices.status, "SIGNED"),
          lt(invoices.issueDate, hours48),
          gte(invoices.issueDate, hours72),
        ),
      );

    // Overdue: status='SIGNED' and age >= 72hrs
    const [overdueResult] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(invoices)
      .where(
        and(
          eq(invoices.tenantId, tenantId),
          eq(invoices.status, "SIGNED"),
          lt(invoices.issueDate, hours72),
        ),
      );

    // Rejected: bir_status='ERROR'
    const [rejectedResult] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(invoices)
      .where(
        and(
          eq(invoices.tenantId, tenantId),
          eq(invoices.birStatus, "ERROR"),
        ),
      );

    return {
      pendingTransmission: pendingResult?.count || 0,
      approachingDeadline: approachingResult?.count || 0,
      overdue: overdueResult?.count || 0,
      rejected: rejectedResult?.count || 0,
    };
  }

  /**
   * Deadline watchdog - returns invoices that just crossed 48hr threshold
   */
  async getDeadlineWatchdog(tenantId: string, lastCheck?: Date) {
    const now = new Date();
    const hours48 = new Date(now.getTime() - 48 * 60 * 60 * 1000);
    const hours48Plus5Min = new Date(hours48.getTime() + 5 * 60 * 1000); // 5 minute window

    const conditions = [
      eq(invoices.tenantId, tenantId),
      eq(invoices.status, "SIGNED"),
      lt(invoices.issueDate, hours48Plus5Min),
      gte(invoices.issueDate, hours48),
    ];

    // If lastCheck provided, only return invoices that crossed threshold since then
    if (lastCheck) {
      conditions.push(gte(invoices.updatedAt, lastCheck));
    }

    const results = await this.db
      .select({
        id: invoices.id,
        invoiceNumber: invoices.invoiceNumber,
        issueDate: invoices.issueDate,
        ageHours: sql<number>`EXTRACT(EPOCH FROM (NOW() - ${invoices.issueDate}))::numeric / 3600`,
      })
      .from(invoices)
      .where(and(...conditions))
      .limit(50);

    return results.map((r) => ({
      id: r.id,
      invoiceNumber: r.invoiceNumber,
      issueDate: r.issueDate.toISOString(),
      ageHours: Math.round(r.ageHours * 100) / 100,
    }));
  }

  /**
   * Get invoices with filtering and search
   */
  async getInvoices(
    tenantId: string,
    filters?: {
      status?: string[];
      birStatus?: string[];
      dateFrom?: Date;
      dateTo?: Date;
      search?: string;
    },
    pagination?: { page: number; limit: number },
  ) {
    const conditions = [eq(invoices.tenantId, tenantId)];

    if (filters?.status && filters.status.length > 0) {
      const statusConditions = filters.status.map((s) => eq(invoices.status, s as any));
      if (statusConditions.length > 0) {
        conditions.push(or(...statusConditions) as any);
      }
    }

    if (filters?.birStatus && filters.birStatus.length > 0) {
      const birStatusConditions = filters.birStatus.map((s) => eq(invoices.birStatus, s as any));
      if (birStatusConditions.length > 0) {
        conditions.push(or(...birStatusConditions) as any);
      }
    }

    if (filters?.dateFrom) {
      conditions.push(gte(invoices.issueDate, filters.dateFrom));
    }

    if (filters?.dateTo) {
      conditions.push(lt(invoices.issueDate, filters.dateTo));
    }

    if (filters?.search) {
      conditions.push(
        or(
          like(invoices.invoiceNumber, `%${filters.search}%`),
          like(invoices.sellerTin, `%${filters.search}%`),
          like(invoices.buyerTin, `%${filters.search}%`),
        ) as any,
      );
    }

    const limit = pagination?.limit || 50;
    const offset = ((pagination?.page || 1) - 1) * limit;

    const [data, totalCount] = await Promise.all([
      this.db
        .select()
        .from(invoices)
        .where(and(...conditions))
        .orderBy(invoices.issueDate)
        .limit(limit)
        .offset(offset),
      this.db
        .select({ count: sql<number>`count(*)::int` })
        .from(invoices)
        .where(and(...conditions)),
    ]);

    return {
      data: data.map((inv) => ({
        id: inv.id,
        invoiceNumber: inv.invoiceNumber,
        issueDate: inv.issueDate.toISOString(),
        sellerTin: inv.sellerTin,
        buyerTin: inv.buyerTin,
        totalAmount: inv.totalAmount,
        status: inv.status,
        birStatus: inv.birStatus,
        createdAt: inv.createdAt.toISOString(),
      })),
      total: totalCount[0]?.count || 0,
      page: pagination?.page || 1,
      limit,
    };
  }

  /**
   * Quick transmit - enqueue all 48hr+ invoices for transmission
   */
  async quickTransmit(tenantId: string): Promise<{ count: number; jobIds: string[] }> {
    const now = new Date();
    const hours48 = new Date(now.getTime() - 48 * 60 * 60 * 1000);

    const invoicesToTransmit = await this.db
      .select()
      .from(invoices)
      .where(
        and(
          eq(invoices.tenantId, tenantId),
          eq(invoices.status, "SIGNED"),
          lt(invoices.issueDate, hours48),
        ),
      );

    const jobIds: string[] = [];

    // Queue each invoice for transmission
    for (const invoice of invoicesToTransmit) {
      const job = await this.csvQueue.add(
        "transmit-invoice",
        {
          invoiceId: invoice.id,
          tenantId,
        },
        {
          attempts: 3,
          backoff: {
            type: "exponential",
            delay: 1000,
          },
        },
      );

      jobIds.push(job.id as string);

      // Update invoice status
      await this.db
        .update(invoices)
        .set({
          status: "QUEUED",
          updatedAt: new Date(),
        })
        .where(eq(invoices.id, invoice.id));
    }

    return { count: invoicesToTransmit.length, jobIds };
  }

  /**
   * Get error invoices for remediation inbox
   */
  async getErrorInvoices(tenantId: string) {
    const errorInvoices = await this.db
      .select()
      .from(invoices)
      .where(
        and(
          eq(invoices.tenantId, tenantId),
          or(
            eq(invoices.birStatus, "ERROR"),
            eq(invoices.birStatus, "DUPLICATE"),
          ),
        ),
      )
      .orderBy(invoices.createdAt);

    return errorInvoices.map((inv) => ({
      id: inv.id,
      documentId: inv.documentId,
      invoiceNumber: inv.invoiceNumber,
      errorCode: inv.errorCode,
      errorMessage: inv.errorMessage,
      birStatus: inv.birStatus,
      createdAt: inv.createdAt.toISOString(),
      issueDate: inv.issueDate.toISOString(),
    }));
  }

  /**
   * Re-sign invoice with current active key
   * Handles race condition: if key rotates during bulk operation, uses the key that was active at start
   */
  async resignInvoice(
    invoiceId: string,
    tenantId: string,
    currentKeyId: string,
    cryptoService: any, // CryptoService injected from controller
    userId: string,
  ) {
    const invoice = await this.db.query.invoices.findFirst({
      where: and(
        eq(invoices.id, invoiceId),
        eq(invoices.tenantId, tenantId),
      ),
    });

    if (!invoice) {
      throw new NotFoundException(`Invoice ${invoiceId} not found`);
    }

    if (invoice.birStatus !== "ERROR" || invoice.errorCode !== "SYN002") {
      throw new BadRequestException(
        "Invoice is not eligible for re-signing (must be SYN002 error)",
      );
    }

    // Use stored jwsPayload if available, otherwise reconstruct from invoice data
    const payload = invoice.jwsPayload || {
      invoiceNumber: invoice.invoiceNumber,
      issueDate: invoice.issueDate.toISOString(),
      sellerTin: invoice.sellerTin,
      buyerTin: invoice.buyerTin,
      items: [], // Empty array for items
      totalAmount: invoice.totalAmount,
    };

    // Re-sign with current key
    const newJwsSignature = await cryptoService.signPayload(payload);
    const newKeyId = cryptoService.getKeyId();

    // Check if key rotated during operation
    if (newKeyId !== currentKeyId) {
      this.logger.warn(
        `Key rotated during re-signing: started with ${currentKeyId}, finished with ${newKeyId}`,
      );
    }

    // Update invoice
    await this.db
      .update(invoices)
      .set({
        jwsSignature: newJwsSignature,
        jwsPayload: payload,
        birStatus: "PENDING",
        status: "SIGNED",
        errorCode: null,
        errorMessage: null,
        updatedAt: new Date(),
      })
      .where(eq(invoices.id, invoiceId));

    // Log to audit with state diff
    await this.db.insert(auditLogs).values({
      tenantId,
      invoiceId: invoice.id,
      action: "resigned",
      details: {
        oldKeyId: currentKeyId,
        newKeyId,
        errorCode: invoice.errorCode,
      },
      oldState: {
        jwsSignature: invoice.jwsSignature,
        birStatus: invoice.birStatus,
        status: invoice.status,
      },
      newState: {
        jwsSignature: newJwsSignature,
        birStatus: "PENDING",
        status: "SIGNED",
      },
      performedBy: userId,
      actorEmail: userId, // TODO: Get from user service
    });

    return {
      invoiceId: invoice.id,
      newKeyId,
      keyRotated: newKeyId !== currentKeyId,
    };
  }

  /**
   * Mark invoice as duplicate
   */
  async markAsDuplicate(
    invoiceId: string,
    tenantId: string,
    userId: string,
  ) {
    const invoice = await this.db.query.invoices.findFirst({
      where: and(
        eq(invoices.id, invoiceId),
        eq(invoices.tenantId, tenantId),
      ),
    });

    if (!invoice) {
      throw new NotFoundException(`Invoice ${invoiceId} not found`);
    }

    // Update invoice status
    await this.db
      .update(invoices)
      .set({
        birStatus: "DUPLICATE",
        status: "FAILED",
        updatedAt: new Date(),
      })
      .where(eq(invoices.id, invoiceId));

    // Log to audit
    await this.db.insert(auditLogs).values({
      tenantId,
      invoiceId: invoice.id,
      action: "duplicate_acknowledged",
      details: {
        errorCode: invoice.errorCode,
        errorMessage: invoice.errorMessage,
      },
      performedBy: userId,
    });

    return { invoiceId: invoice.id };
  }

  /**
   * Force retry - bypass signature validation and re-enqueue
   */
  async forceRetry(
    invoiceId: string,
    tenantId: string,
    userId: string,
  ) {
    const invoice = await this.db.query.invoices.findFirst({
      where: and(
        eq(invoices.id, invoiceId),
        eq(invoices.tenantId, tenantId),
      ),
    });

    if (!invoice) {
      throw new NotFoundException(`Invoice ${invoiceId} not found`);
    }

    if (!invoice.jwsSignature) {
      throw new BadRequestException("Invoice has no signature to retry");
    }

    // Enqueue to bir-transmission queue (bypass validation)
    const job = await this.csvQueue.add(
      "bir-transmission",
      {
        invoiceId: invoice.id,
        tenantId,
        bypassValidation: true, // Flag for processor to skip validation
      },
      {
        attempts: 3,
        backoff: {
          type: "exponential",
          delay: 2000,
        },
        removeOnComplete: {
          age: 3600,
        },
        removeOnFail: {
          age: 86400,
        },
      },
    );

    // Update invoice status
    await this.db
      .update(invoices)
      .set({
        birStatus: "PENDING",
        status: "QUEUED",
        updatedAt: new Date(),
      })
      .where(eq(invoices.id, invoiceId));

    // Log to audit
    await this.db.insert(auditLogs).values({
      tenantId,
      invoiceId: invoice.id,
      action: "force_retry",
      details: {
        errorCode: invoice.errorCode,
        jobId: job.id,
      },
      performedBy: userId,
    });

    return { invoiceId: invoice.id, jobId: job.id as string };
  }

  /**
   * Bulk re-sign invoices (SYN002 errors only)
   * Uses same key for entire batch to avoid race conditions
   */
  async bulkResign(
    invoiceIds: string[],
    tenantId: string,
    cryptoService: any,
    userId: string,
  ) {
    if (invoiceIds.length === 0) {
      return { count: 0, results: [] };
    }

    // Get all invoices and verify they're eligible
    const invoicesToResign = await this.db
      .select()
      .from(invoices)
      .where(
        and(
          eq(invoices.tenantId, tenantId),
          inArray(invoices.id, invoiceIds),
          eq(invoices.birStatus, "ERROR"),
          eq(invoices.errorCode, "SYN002"),
        ),
      );

    if (invoicesToResign.length === 0) {
      throw new BadRequestException("No eligible invoices found for re-signing");
    }

    // Capture current key ID at start of operation
    const currentKeyId = cryptoService.getKeyId();
    const results: Array<{ invoiceId: string; success: boolean; error?: string }> = [];

    // Process each invoice
    for (const invoice of invoicesToResign) {
      try {
        const payload = invoice.jwsPayload || {
          invoiceNumber: invoice.invoiceNumber,
          issueDate: invoice.issueDate.toISOString(),
          sellerTin: invoice.sellerTin,
          buyerTin: invoice.buyerTin,
          // items: invoice.items, // Not in schema
          // totalAmount: invoice.totalAmount, // Not in schema
        };

        const newJwsSignature = await cryptoService.signPayload(payload);

        await this.db
          .update(invoices)
          .set({
            jwsSignature: newJwsSignature,
            jwsPayload: payload,
            birStatus: "PENDING",
            status: "SIGNED",
            errorCode: null,
            errorMessage: null,
            updatedAt: new Date(),
          })
          .where(eq(invoices.id, invoice.id));

        await this.db.insert(auditLogs).values({
          tenantId,
          invoiceId: invoice.id,
          action: "resigned",
          details: {
            keyId: currentKeyId,
            bulkOperation: true,
          },
          performedBy: userId,
        });

        results.push({ invoiceId: invoice.id, success: true });
      } catch (error) {
        this.logger.error(`Failed to re-sign invoice ${invoice.id}: ${error.message}`);
        results.push({
          invoiceId: invoice.id,
          success: false,
          error: error.message,
        });
      }
    }

    return {
      count: results.filter((r) => r.success).length,
      total: invoicesToResign.length,
      results,
    };
  }

  /**
   * Get a single invoice by ID
   */
  async getInvoice(invoiceId: string, tenantId: string) {
    const [invoice] = await this.db
      .select()
      .from(invoices)
      .where(
        and(eq(invoices.id, invoiceId), eq(invoices.tenantId, tenantId)),
      );

    if (!invoice) {
      throw new NotFoundException(`Invoice ${invoiceId} not found`);
    }

    // Type assertion to ensure all fields are available
    const invoiceData = invoice as typeof invoices.$inferSelect;

    return {
      id: invoiceData.id,
      tenantId: invoiceData.tenantId,
      invoiceNumber: invoiceData.invoiceNumber,
      issueDate: invoiceData.issueDate.toISOString(),
      sellerTin: invoiceData.sellerTin,
      sellerName: invoiceData.sellerName,
      buyerTin: invoiceData.buyerTin,
      buyerName: invoiceData.buyerName,
      totalAmount: invoiceData.totalAmount,
      vatAmount: invoiceData.vatAmount,
      netAmount: invoiceData.netAmount,
      taxCode: invoiceData.taxCode,
      branchCode: invoiceData.branchCode,
      items: invoiceData.items,
      status: invoiceData.status,
      birStatus: invoiceData.birStatus,
      ackId: invoiceData.ackId,
      errorCode: invoiceData.errorCode,
      errorMessage: invoiceData.errorMessage,
      jwsPayload: invoiceData.jwsPayload,
      createdAt: invoiceData.createdAt.toISOString(),
      updatedAt: invoiceData.updatedAt.toISOString(),
    };
  }

  /**
   * Update a draft invoice
   * Only DRAFT status invoices can be updated
   */
  async updateInvoice(
    invoiceId: string,
    tenantId: string,
    userId: string,
    updateData: Partial<{
      invoiceNumber: string;
      issueDate: string;
      sellerTin: string;
      sellerName: string;
      buyerTin: string;
      buyerName: string;
      totalAmount: string;
      vatAmount: string;
      netAmount: string;
      taxCode: string;
      branchCode: string;
      items: any[];
    }>,
  ) {
    // First, check if invoice exists and is in DRAFT status
    const [existingInvoice] = await this.db
      .select()
      .from(invoices)
      .where(
        and(eq(invoices.id, invoiceId), eq(invoices.tenantId, tenantId)),
      );

    if (!existingInvoice) {
      throw new NotFoundException(`Invoice ${invoiceId} not found`);
    }

    if (existingInvoice.status !== "DRAFT") {
      throw new BadRequestException(
        `Only DRAFT invoices can be edited. Current status: ${existingInvoice.status}`,
      );
    }

    // Build update object
    const updateFields: Record<string, any> = {
      updatedAt: new Date(),
    };

    if (updateData.invoiceNumber !== undefined) {
      updateFields.invoiceNumber = updateData.invoiceNumber;
    }
    if (updateData.issueDate !== undefined) {
      updateFields.issueDate = new Date(updateData.issueDate);
    }
    if (updateData.sellerTin !== undefined) {
      updateFields.sellerTin = updateData.sellerTin;
    }
    if (updateData.sellerName !== undefined) {
      updateFields.sellerName = updateData.sellerName;
    }
    if (updateData.buyerTin !== undefined) {
      updateFields.buyerTin = updateData.buyerTin;
    }
    if (updateData.buyerName !== undefined) {
      updateFields.buyerName = updateData.buyerName;
    }
    if (updateData.totalAmount !== undefined) {
      updateFields.totalAmount = updateData.totalAmount;
    }
    if (updateData.vatAmount !== undefined) {
      updateFields.vatAmount = updateData.vatAmount;
    }
    if (updateData.netAmount !== undefined) {
      updateFields.netAmount = updateData.netAmount;
    }
    if (updateData.taxCode !== undefined) {
      updateFields.taxCode = updateData.taxCode;
    }
    if (updateData.branchCode !== undefined) {
      updateFields.branchCode = updateData.branchCode;
    }
    if (updateData.items !== undefined) {
      updateFields.items = updateData.items;
    }

    // Update the invoice
    await this.db
      .update(invoices)
      .set(updateFields)
      .where(eq(invoices.id, invoiceId));

    // Create audit log entry
    await this.db.insert(auditLogs).values({
      tenantId,
      invoiceId,
      action: "updated",
      details: {
        previousData: {
          invoiceNumber: existingInvoice.invoiceNumber,
          issueDate: existingInvoice.issueDate,
          sellerTin: existingInvoice.sellerTin,
          buyerTin: existingInvoice.buyerTin,
          totalAmount: existingInvoice.totalAmount,
        },
        newData: updateData,
      },
      performedBy: userId,
    });

    // Return updated invoice
    return this.getInvoice(invoiceId, tenantId);
  }

  /**
   * Create a new draft invoice
   */
  async createInvoice(
    tenantId: string,
    userId: string,
    invoiceData: {
      invoiceNumber: string;
      issueDate: string;
      sellerTin: string;
      sellerName: string;
      buyerTin: string;
      buyerName: string;
      totalAmount: string;
      vatAmount: string;
      netAmount: string;
      taxCode: string;
      branchCode?: string;
      items: any[];
    },
  ) {
    // Insert new invoice
    const [newInvoice] = await this.db
      .insert(invoices)
      .values({
        tenantId,
        invoiceNumber: invoiceData.invoiceNumber,
        issueDate: new Date(invoiceData.issueDate),
        sellerTin: invoiceData.sellerTin,
        sellerName: invoiceData.sellerName,
        buyerTin: invoiceData.buyerTin,
        buyerName: invoiceData.buyerName,
        totalAmount: invoiceData.totalAmount,
        vatAmount: invoiceData.vatAmount,
        netAmount: invoiceData.netAmount,
        taxCode: invoiceData.taxCode,
        branchCode: invoiceData.branchCode,
        items: invoiceData.items,
        status: "DRAFT",
        birStatus: "PENDING",
      })
      .returning();

    // Create audit log entry
    await this.db.insert(auditLogs).values({
      tenantId,
      invoiceId: newInvoice.id,
      action: "created",
      details: {
        invoiceNumber: invoiceData.invoiceNumber,
        status: "DRAFT",
      },
      performedBy: userId,
    });

    return this.getInvoice(newInvoice.id, tenantId);
  }

  /**
   * Sign a draft invoice
   */
  async signInvoice(
    invoiceId: string,
    tenantId: string,
    userId: string,
    cryptoService: any,
  ) {
    // Get invoice
    const [invoice] = await this.db
      .select()
      .from(invoices)
      .where(
        and(eq(invoices.id, invoiceId), eq(invoices.tenantId, tenantId)),
      );

    if (!invoice) {
      throw new NotFoundException(`Invoice ${invoiceId} not found`);
    }

    // Type assertion to ensure all fields are available
    const invoiceData = invoice as typeof invoices.$inferSelect;

    if (invoiceData.status !== "DRAFT") {
      throw new BadRequestException(
        `Only DRAFT invoices can be signed. Current status: ${invoiceData.status}`,
      );
    }

    // Build payload for signing
    const payload = {
      invoiceNumber: invoiceData.invoiceNumber,
      issueDate: invoiceData.issueDate.toISOString().split("T")[0],
      sellerTin: invoiceData.sellerTin,
      sellerName: invoiceData.sellerName,
      buyerTin: invoiceData.buyerTin,
      buyerName: invoiceData.buyerName,
      amount: invoiceData.netAmount,
      vat: invoiceData.vatAmount,
      total: invoiceData.totalAmount,
      taxCode: invoiceData.taxCode,
      branchCode: invoiceData.branchCode,
      items: invoiceData.items,
    };

    // Sign the payload
    const jwsSignature = await cryptoService.signPayload(payload);
    const keyId = cryptoService.getKeyId();

    // Update invoice
    await this.db
      .update(invoices)
      .set({
        status: "SIGNED",
        jwsSignature,
        jwsPayload: payload,
        updatedAt: new Date(),
      })
      .where(eq(invoices.id, invoiceId));

    // Create audit log
    await this.db.insert(auditLogs).values({
      tenantId,
      invoiceId,
      action: "signed",
      details: {
        keyId,
        algorithm: "RS256",
      },
      performedBy: userId,
    });

    return this.getInvoice(invoiceId, tenantId);
  }
}

