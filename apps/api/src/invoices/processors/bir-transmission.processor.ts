import { Processor, WorkerHost, OnWorkerEvent } from "@nestjs/bullmq";
import { Injectable, Inject, Logger } from "@nestjs/common";
import { Job } from "bullmq";
import { InjectQueue } from "@nestjs/bullmq";
import { Queue } from "bullmq";
import { invoices, auditLogs, transmissionQueue, notifications, users } from "@repo/db";
import { eq, and } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as schema from "@repo/db";
import { BirApiService, BirResponse } from "../../bir/bir-api.service";

/**
 * BIR Transmission Job Data
 */
export interface BirTransmissionJobData {
  invoiceId: string;
  tenantId: string;
  priority?: "urgent" | "normal" | "low";
  bypassValidation?: boolean;
  retryAttempt?: number;
}

/**
 * BIR Error Codes (TOR Section 4.1)
 * SUC001: Success - Update status=TRANSMITTED, store ackId
 * SYN002: Signature error - status=FAILED_SIGNING, admin alert
 * SYN003: Duplicate document - status=DUPLICATE, user warning
 * FRS001: Not found - trigger retry with exponential backoff
 */
const BIR_ERROR_HANDLERS: Record<string, {
  status: string;
  birStatus: string;
  notificationType?: string;
  shouldRetry: boolean;
}> = {
  SUC001: {
    status: "TRANSMITTED",
    birStatus: "ACCEPTED",
    shouldRetry: false,
  },
  SYN002: {
    status: "FAILED",
    birStatus: "ERROR",
    notificationType: "transmission_failed",
    shouldRetry: false, // Requires re-signing, not retry
  },
  SYN003: {
    status: "FAILED",
    birStatus: "DUPLICATE",
    notificationType: "duplicate_error",
    shouldRetry: false,
  },
  FRS001: {
    status: "QUEUED",
    birStatus: "PENDING",
    shouldRetry: true, // Transient error, retry
  },
};

@Injectable()
@Processor("bir-transmission", {
  concurrency: 5, // Process 5 jobs concurrently
  limiter: {
    max: 10, // Max 10 jobs per minute (rate limiting)
    duration: 60000,
  },
})
export class BirTransmissionProcessor extends WorkerHost {
  private readonly logger = new Logger(BirTransmissionProcessor.name);

  constructor(
    @Inject("DB") private db: PostgresJsDatabase<typeof schema>,
    @InjectQueue("email-notifications") private emailQueue: Queue,
    private birApiService: BirApiService,
  ) {
    super();
  }

  /**
   * Main job processor
   */
  async process(job: Job<BirTransmissionJobData>): Promise<BirResponse> {
    const { invoiceId, tenantId, bypassValidation } = job.data;

    this.logger.log(`Processing BIR transmission for invoice ${invoiceId}`);

    try {
      // 1. Fetch the invoice
      const invoiceResult = await this.db.query.invoices.findFirst({
        where: and(
          eq(invoices.id, invoiceId),
          eq(invoices.tenantId, tenantId),
        ),
      });

      if (!invoiceResult) {
        throw new Error(`Invoice ${invoiceId} not found`);
      }

      // Type assertion to ensure all fields are available
      const invoice = invoiceResult as typeof invoices.$inferSelect;

      // 2. Validate invoice has JWS signature
      if (!invoice.jwsSignature && !bypassValidation) {
        throw new Error(`Invoice ${invoiceId} has no JWS signature`);
      }

      // 3. Update transmission queue status
      await this.updateTransmissionQueueStatus(job.id as string, "PROCESSING");

      // 4. Submit to BIR API
      const response = await this.birApiService.submitInvoice({
        invoiceId: invoice.id,
        documentId: invoice.documentId || invoice.invoiceNumber,
        jwsPayload: invoice.jwsSignature!,
        tenantId,
      });

      // 5. Handle response based on error code
      const handler = BIR_ERROR_HANDLERS[response.code] || {
        status: "FAILED",
        birStatus: "ERROR",
        shouldRetry: false,
      };

      // 6. Update invoice status
      await this.db
        .update(invoices)
        .set({
          status: handler.status as any,
          birStatus: handler.birStatus as any,
          ackId: response.ackId,
          errorCode: response.code === "SUC001" ? null : response.code,
          errorMessage: response.code === "SUC001" ? null : response.message,
          transmittedAt: response.code === "SUC001" ? new Date() : null,
          retryCount: String(parseInt(invoice.retryCount || "0") + 1),
          updatedAt: new Date(),
        })
        .where(eq(invoices.id, invoiceId));

      // 7. Log to audit trail
      await this.logAudit(invoice, response, tenantId);

      // 8. Send notification if needed
      if (handler.notificationType) {
        await this.sendNotification(invoice, response, tenantId, handler.notificationType);
      }

      // 9. Update transmission queue status
      await this.updateTransmissionQueueStatus(
        job.id as string,
        response.code === "SUC001" ? "COMPLETED" : "FAILED",
        response.message,
      );

      // 10. If should retry, throw to trigger BullMQ retry
      if (handler.shouldRetry) {
        throw new Error(`BIR API returned ${response.code}: ${response.message} (will retry)`);
      }

      this.logger.log(`BIR transmission completed for invoice ${invoiceId}: ${response.code}`);
      return response;

    } catch (error) {
      this.logger.error(`BIR transmission failed for invoice ${invoiceId}: ${error.message}`);
      
      // Update transmission queue with error
      await this.updateTransmissionQueueStatus(
        job.id as string,
        "FAILED",
        error.message,
      );

      throw error; // Re-throw for BullMQ retry handling
    }
  }

  /**
   * Update transmission queue record
   */
  private async updateTransmissionQueueStatus(
    jobId: string,
    status: string,
    error?: string,
  ) {
    try {
      await this.db
        .update(transmissionQueue)
        .set({
          status,
          lastError: error,
          ...(status === "PROCESSING" ? { startedAt: new Date() } : {}),
          ...(status === "COMPLETED" || status === "FAILED" ? { completedAt: new Date() } : {}),
          updatedAt: new Date(),
        })
        .where(eq(transmissionQueue.bullmqJobId, jobId));
    } catch {
      // Non-critical, log and continue
      this.logger.warn(`Failed to update transmission queue for job ${jobId}`);
    }
  }

  /**
   * Log transmission attempt to audit trail
   */
  private async logAudit(
    invoice: typeof invoices.$inferSelect,
    response: BirResponse,
    tenantId: string,
  ) {
    await this.db.insert(auditLogs).values({
      tenantId,
      invoiceId: invoice.id,
      action: response.code === "SUC001" ? "invoice_transmitted" : "transmission_failed",
      actionType: "transmit",
      oldState: {
        status: invoice.status,
        birStatus: invoice.birStatus,
      },
      newState: {
        status: BIR_ERROR_HANDLERS[response.code]?.status || "FAILED",
        birStatus: BIR_ERROR_HANDLERS[response.code]?.birStatus || "ERROR",
        ackId: response.ackId,
        errorCode: response.code,
      },
      details: {
        birCode: response.code,
        birMessage: response.message,
        ackId: response.ackId,
        timestamp: new Date().toISOString(),
      },
    });
  }

  /**
   * Send notification for transmission result
   */
  private async sendNotification(
    invoice: typeof invoices.$inferSelect,
    response: BirResponse,
    tenantId: string,
    notificationType: string,
  ) {
    // Get tenant admin users for notification
    const adminUsersResult = await this.db.query.users.findMany({
      where: and(
        eq(users.tenantId, tenantId),
        eq(users.role, "admin"),
      ),
    });
    
    const adminUsers = adminUsersResult as Array<typeof users.$inferSelect>;

    for (const user of adminUsers) {
      // Create in-app notification
      await this.db.insert(notifications).values({
        tenantId,
        userId: user.id,
        type: notificationType,
        title: notificationType === "duplicate_error"
          ? "Duplicate Invoice Detected"
          : "Transmission Failed",
        message: notificationType === "duplicate_error"
          ? `Invoice ${invoice.invoiceNumber} was rejected as duplicate by BIR (${response.code})`
          : `Invoice ${invoice.invoiceNumber} transmission failed: ${response.message}`,
        invoiceId: invoice.id,
        actionUrl: `/dashboard/invoices/${invoice.id}`,
        actionLabel: "View Invoice",
        metadata: {
          errorCode: response.code,
          errorMessage: response.message,
        },
      });

      // Queue email notification
      await this.emailQueue.add("send-email", {
        type: notificationType,
        to: user.email,
        data: {
          invoiceNumber: invoice.invoiceNumber,
          errorCode: response.code,
          errorMessage: response.message,
          invoiceUrl: `/dashboard/invoices/${invoice.id}`,
        },
      });
    }
  }

  /**
   * Handle job completion
   */
  @OnWorkerEvent("completed")
  onCompleted(job: Job<BirTransmissionJobData>) {
    this.logger.log(`Job ${job.id} completed for invoice ${job.data.invoiceId}`);
  }

  /**
   * Handle job failure
   */
  @OnWorkerEvent("failed")
  onFailed(job: Job<BirTransmissionJobData>, error: Error) {
    this.logger.error(
      `Job ${job.id} failed for invoice ${job.data.invoiceId}: ${error.message}`,
      error.stack,
    );
  }

  /**
   * Handle job stalled (worker crashed)
   */
  @OnWorkerEvent("stalled")
  onStalled(jobId: string) {
    this.logger.warn(`Job ${jobId} stalled - worker may have crashed`);
  }
}

