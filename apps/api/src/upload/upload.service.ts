import { Injectable, Inject, Logger, BadRequestException, NotFoundException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { InjectQueue } from "@nestjs/bullmq";
import { Queue } from "bullmq";
import { eq } from "drizzle-orm";
import { uploadJobs } from "@repo/db";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as schema from "@repo/db";
import { createClient } from "@supabase/supabase-js";
import type {
  RequestUploadUrlRequestDto,
  RequestUploadUrlResponseDto,
  TriggerCsvProcessingRequestDto,
  TriggerCsvProcessingResponseDto,
  UploadJobDto,
  RetryErrorsRequestDto,
} from "@repo/shared";

@Injectable()
export class UploadService {
  private readonly logger = new Logger(UploadService.name);
  private supabaseClient: ReturnType<typeof createClient> | null = null;

  constructor(
    @Inject("DB") private db: PostgresJsDatabase<typeof schema>,
    @InjectQueue("csv-queue") private csvQueue: Queue,
    private configService: ConfigService,
  ) {
    // Initialize Supabase client for storage operations
    const supabaseUrl = this.configService.get<string>("SUPABASE_URL");
    const supabaseServiceKey = this.configService.get<string>("SUPABASE_SERVICE_ROLE_KEY");

    if (supabaseUrl && supabaseServiceKey) {
      this.supabaseClient = createClient(supabaseUrl, supabaseServiceKey);
    }
  }

  /**
   * Request a pre-signed URL for uploading CSV to Supabase Storage
   */
  async requestUploadUrl(
    request: RequestUploadUrlRequestDto,
    userId: string,
  ): Promise<RequestUploadUrlResponseDto> {
    if (!this.supabaseClient) {
      throw new BadRequestException("Supabase storage not configured");
    }

    const fileExt = request.fileName.split(".").pop() || "csv";
    const fileKey = `csv-uploads/${userId}/${Date.now()}.${fileExt}`;

    // Create signed upload URL (1 hour expiry)
    // Note: Supabase doesn't have createSignedUploadUrl, we'll use createSignedUrl for download
    // For upload, we'll return a presigned POST URL or use direct upload with service key
    // For now, return a URL that the client can use with PUT method
    const expiresIn = 3600;
    const { data, error } = await this.supabaseClient.storage
      .from("csv-uploads")
      .createSignedUrl(fileKey, expiresIn);

    // Return fileKey - client will upload directly using Supabase JS client
    // The uploadUrl field is kept for API compatibility but client uses fileKey
    return {
      uploadUrl: `supabase://csv-uploads/${fileKey}`, // Placeholder, client uses fileKey
      fileKey,
      expiresIn: 3600, // 1 hour
    };
  }

  /**
   * Trigger CSV processing after upload
   */
  async triggerCsvProcessing(
    request: TriggerCsvProcessingRequestDto,
    userId: string,
    tenantId: string,
  ): Promise<TriggerCsvProcessingResponseDto> {
    if (!this.supabaseClient) {
      throw new BadRequestException("Supabase storage not configured");
    }

    // Get file metadata from storage
    const fileKey = request.fileKey;
    const { data: fileData, error: fileError } = await this.supabaseClient.storage
      .from("csv-uploads")
      .list(fileKey.split("/").slice(0, -1).join("/"), {
        search: fileKey.split("/").pop(),
      });

    if (fileError || !fileData || fileData.length === 0) {
      throw new NotFoundException("File not found in storage");
    }

    const fileName = fileData[0].name;

    // Create job record in database
    const [jobRecord] = await this.db
      .insert(uploadJobs)
      .values({
        tenantId,
        bullmqJobId: "pending", // Will be updated after job creation
        fileKey: request.fileKey,
        fileName,
        status: "PENDING",
        processedRows: "0",
        validRows: "0",
        invalidRows: "0",
        insertedCount: "0",
      })
      .returning();

    // Queue the job in BullMQ
    const job = await this.csvQueue.add(
      "process-csv",
      {
        fileKey: request.fileKey,
        fileName,
        jobId: jobRecord.id,
        userId,
        uploadedAt: new Date().toISOString(),
      },
      {
        attempts: 3,
        backoff: {
          type: "exponential",
          delay: 1000,
        },
      },
    );

    // Update job record with BullMQ job ID
    await this.db
      .update(uploadJobs)
      .set({
        bullmqJobId: job.id as string,
        updatedAt: new Date(),
      })
      .where(eq(uploadJobs.id, jobRecord.id));

    return {
      jobId: jobRecord.id,
      message: "CSV processing started",
    };
  }

  /**
   * Get job status
   */
  async getJobStatus(jobId: string): Promise<UploadJobDto> {
    const job = await this.db
      .select()
      .from(uploadJobs)
      .where(eq(uploadJobs.id, jobId))
      .limit(1);

    if (job.length === 0) {
      throw new NotFoundException(`Job ${jobId} not found`);
    }

    const j = job[0];

    // Also check BullMQ job status
    let bullmqStatus = "unknown";
    try {
      const bullmqJob = await this.csvQueue.getJob(j.bullmqJobId);
      if (bullmqJob) {
        const state = await bullmqJob.getState();
        bullmqStatus = state;
      }
    } catch (error) {
      this.logger.warn(`Failed to get BullMQ job status: ${error}`);
    }

    return {
      id: j.id,
      tenantId: "default", // TODO: Get from user context
      fileKey: j.fileKey,
      fileName: j.fileName,
      status: j.status,
      totalRows: Number(j.totalRows) || 0,
      processedRows: Number(j.processedRows) || 0,
      successCount: Number(j.validRows) || 0,
      errorCount: Number(j.invalidRows) || 0,
      errorReportUrl: j.errorReportUrl ?? undefined,
      startedAt: j.startedAt ?? undefined,
      completedAt: j.completedAt ?? undefined,
      createdAt: j.createdAt,
    };
  }

  /**
   * Retry processing failed rows
   */
  async retryErrors(request: RetryErrorsRequestDto, tenantId: string): Promise<TriggerCsvProcessingResponseDto> {
    const job = await this.db
      .select()
      .from(uploadJobs)
      .where(eq(uploadJobs.id, request.jobId))
      .limit(1);

    if (job.length === 0) {
      throw new NotFoundException(`Job ${request.jobId} not found`);
    }

    const originalJob = job[0];

    if (!originalJob.errors || originalJob.errors.length === 0) {
      throw new BadRequestException("No errors to retry");
    }

    // Create new job for retry
    const [retryJob] = await this.db
      .insert(uploadJobs)
      .values({
        tenantId,
        bullmqJobId: "pending", // Will be updated after job creation
        fileKey: originalJob.fileKey,
        fileName: `retry-${originalJob.fileName}`,
        status: "PENDING",
        processedRows: "0",
        validRows: "0",
        invalidRows: "0",
        insertedCount: "0",
        errors: originalJob.errors, // Pass errors to processor
      })
      .returning();

    // Queue retry job
    const bullmqJob = await this.csvQueue.add(
      "process-csv",
      {
        fileKey: originalJob.fileKey,
        fileName: retryJob.fileName,
        jobId: retryJob.id,
        userId: "system", // System retry
        uploadedAt: new Date().toISOString(),
        retryErrors: true, // Flag for processor
      },
      {
        attempts: 3,
        backoff: {
          type: "exponential",
          delay: 1000,
        },
      },
    );

    await this.db
      .update(uploadJobs)
      .set({
        bullmqJobId: bullmqJob.id as string,
        updatedAt: new Date(),
      })
      .where(eq(uploadJobs.id, retryJob.id));

    return {
      jobId: retryJob.id,
      message: `Retrying ${(originalJob.errors as any[]).length} failed rows`,
    };
  }
}

