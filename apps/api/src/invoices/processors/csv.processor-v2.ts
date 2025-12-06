import { Processor, WorkerHost, OnWorkerEvent } from "@nestjs/bullmq";
import { Logger, Inject } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Job } from "bullmq";
import { eq } from "drizzle-orm";
import { uploadJobs } from "@repo/db";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as schema from "@repo/db";
import { createClient } from "@supabase/supabase-js";
import csvParser from "csv-parser";
import { Readable } from "stream";
import { BirInvoiceSchema, type BirInvoice } from "@repo/shared";
import { CryptoService } from "../crypto.service";
import { InvoicesService } from "../invoices.service";

export interface CsvJobDataV2 {
  fileKey: string;
  fileName: string;
  jobId: string;
  userId: string;
  uploadedAt: string;
  retryErrors?: boolean;
}

interface CsvRow {
  invoiceNumber: string;
  issueDate: string;
  sellerTin: string;
  buyerTin: string;
  items: string; // JSON string
  totalAmount: string;
}

interface ProcessingResult {
  totalRows: number;
  validRows: number;
  invalidRows: number;
  insertedCount: number;
  errors: Array<{ row: number; error: string; rawData: Record<string, string> }>;
}

@Processor("csv-queue")
export class CsvProcessorV2 extends WorkerHost {
  private readonly logger = new Logger(CsvProcessorV2.name);
  private readonly BATCH_SIZE = 100;
  private supabaseClient: ReturnType<typeof createClient> | null = null;

  constructor(
    @Inject("DB") private db: PostgresJsDatabase<typeof schema>,
    private cryptoService: CryptoService,
    private invoicesService: InvoicesService,
    private configService: ConfigService,
  ) {
    super();

    // Initialize Supabase client
    const supabaseUrl = this.configService.get<string>("SUPABASE_URL");
    const supabaseServiceKey = this.configService.get<string>("SUPABASE_SERVICE_ROLE_KEY");

    if (supabaseUrl && supabaseServiceKey) {
      this.supabaseClient = createClient(supabaseUrl, supabaseServiceKey);
    }
  }

  async process(job: Job<CsvJobDataV2>): Promise<ProcessingResult> {
    const { fileKey, fileName, jobId } = job.data;
    this.logger.log(`Processing CSV file: ${fileName} (Job ${job.id}, DB Job ${jobId})`);

    // Update job status to PROCESSING
    await this.db
      .update(uploadJobs)
      .set({
        status: "PROCESSING",
        startedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(uploadJobs.id, jobId));

    const result: ProcessingResult = {
      totalRows: 0,
      validRows: 0,
      invalidRows: 0,
      insertedCount: 0,
      errors: [],
    };

    const batch: Array<{ invoice: BirInvoice; jwsSignature: string }> = [];

    try {
      // Download file from Supabase Storage
      if (!this.supabaseClient) {
        throw new Error("Supabase client not initialized");
      }

      const { data: fileData, error: downloadError } = await this.supabaseClient.storage
        .from("csv-uploads")
        .download(fileKey);

      if (downloadError || !fileData) {
        throw new Error(`Failed to download file: ${downloadError?.message}`);
      }

      // Convert Blob to stream
      const buffer = Buffer.from(await fileData.arrayBuffer());
      const stream = Readable.from(buffer);

      // Process CSV
      await new Promise<void>((resolve, reject) => {
        stream
          .pipe(csvParser())
          .on("data", async (row: CsvRow) => {
            result.totalRows++;

            stream.pause();

            try {
              // Parse items JSON
              let items;
              try {
                items = JSON.parse(row.items);
              } catch {
                throw new Error("Invalid JSON in items column");
              }

              // Construct invoice object
              const invoiceData = {
                invoiceNumber: row.invoiceNumber,
                issueDate: row.issueDate,
                sellerTin: row.sellerTin,
                buyerTin: row.buyerTin,
                items,
                totalAmount: row.totalAmount,
              };

              // Validate against BirInvoiceSchema
              const validationResult = BirInvoiceSchema.safeParse(invoiceData);

              if (!validationResult.success) {
                const errorMessages = validationResult.error.errors
                  .map((e) => `${e.path.join(".")}: ${e.message}`)
                  .join("; ");

                throw new Error(`Validation failed: ${errorMessages}`);
              }

              const validInvoice = validationResult.data;

              // Sign the payload using RS256
              const jwsSignature = await this.cryptoService.signPayload(validInvoice);

              batch.push({ invoice: validInvoice, jwsSignature });
              result.validRows++;

              // Batch insert when batch is full
              if (batch.length >= this.BATCH_SIZE) {
                const inserted = await this.invoicesService.batchInsertInvoices([...batch]);
                result.insertedCount += inserted;
                batch.length = 0;
              }

              // Update job progress in database
              const progress = Math.round((result.totalRows / (result.totalRows + 100)) * 100);
              await job.updateProgress(progress);

              await this.db
                .update(uploadJobs)
                .set({
                  processedRows: result.totalRows.toString(),
                  validRows: result.validRows.toString(),
                  invalidRows: result.invalidRows.toString(),
                  insertedCount: result.insertedCount.toString(),
                  updatedAt: new Date(),
                })
                .where(eq(uploadJobs.id, jobId));
            } catch (error) {
              result.invalidRows++;
              const errorMsg = error instanceof Error ? error.message : "Unknown error";
              result.errors.push({
                row: result.totalRows,
                error: errorMsg,
                rawData: { ...row } as Record<string, string>,
              });

              this.logger.warn(`Row ${result.totalRows} failed: ${errorMsg}`);

              // Update error count
              await this.db
                .update(uploadJobs)
                .set({
                  invalidRows: result.invalidRows.toString(),
                  errors: result.errors,
                  updatedAt: new Date(),
                })
                .where(eq(uploadJobs.id, jobId));
            }

            stream.resume();
          })
          .on("end", async () => {
            try {
              // Insert remaining batch
              if (batch.length > 0) {
                const inserted = await this.invoicesService.batchInsertInvoices(batch);
                result.insertedCount += inserted;
              }

              // Generate error report CSV if there are errors
              let errorReportUrl: string | null = null;
              if (result.errors.length > 0 && this.supabaseClient) {
                const errorCsv = this.generateErrorCsv(result.errors);
                const errorFileKey = `error-reports/${jobId}.csv`;

                const { error: uploadError } = await this.supabaseClient.storage
                  .from("csv-uploads")
                  .upload(errorFileKey, errorCsv, {
                    contentType: "text/csv",
                    upsert: true,
                  });

                if (!uploadError) {
                  const { data: signedUrl } = await this.supabaseClient.storage
                    .from("csv-uploads")
                    .createSignedUrl(errorFileKey, 86400); // 24 hours

                  if (signedUrl) {
                    errorReportUrl = signedUrl.signedUrl;
                  }
                }
              }

              // Update job as completed
              await this.db
                .update(uploadJobs)
                .set({
                  status: "COMPLETED",
                  totalRows: result.totalRows.toString(),
                  processedRows: result.totalRows.toString(),
                  validRows: result.validRows.toString(),
                  invalidRows: result.invalidRows.toString(),
                  insertedCount: result.insertedCount.toString(),
                  errorReportUrl,
                  errors: result.errors,
                  completedAt: new Date(),
                  updatedAt: new Date(),
                })
                .where(eq(uploadJobs.id, jobId));

              this.logger.log(
                `CSV processing complete: ${result.validRows}/${result.totalRows} valid rows, ${result.insertedCount} inserted`,
              );

              resolve();
            } catch (error) {
              reject(error);
            }
          })
          .on("error", (error) => {
            this.logger.error(`CSV parsing error: ${error.message}`);
            reject(error);
          });
      });
    } catch (error) {
      // Mark job as failed
      await this.db
        .update(uploadJobs)
        .set({
          status: "FAILED",
          completedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(uploadJobs.id, jobId));

      throw error;
    }

    return result;
  }

  private generateErrorCsv(errors: Array<{ row: number; error: string; rawData: Record<string, string> }>): string {
    const headers = ["row_number", "error_message", "raw_data"];
    const rows = errors.map((e) => [
      e.row.toString(),
      e.error,
      JSON.stringify(e.rawData),
    ]);

    return [headers.join(","), ...rows.map((r) => r.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(","))].join("\n");
  }

  @OnWorkerEvent("completed")
  onCompleted(job: Job<CsvJobDataV2>) {
    this.logger.log(`Job ${job.id} completed for file: ${job.data.fileName}`);
  }

  @OnWorkerEvent("failed")
  onFailed(job: Job<CsvJobDataV2>, error: Error) {
    this.logger.error(`Job ${job.id} failed for file: ${job.data.fileName}`, error.stack);

    // Update job status in database
    if (job.data.jobId) {
      this.db
        .update(uploadJobs)
        .set({
          status: "FAILED",
          completedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(uploadJobs.id, job.data.jobId))
        .catch((err) => this.logger.error(`Failed to update job status: ${err}`));
    }
  }
}

