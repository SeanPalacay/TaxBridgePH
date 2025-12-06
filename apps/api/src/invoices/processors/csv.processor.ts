import { Processor, WorkerHost, OnWorkerEvent } from "@nestjs/bullmq";
import { Logger, Inject } from "@nestjs/common";
import { Job } from "bullmq";
import * as fs from "fs";
import csvParser from "csv-parser";
import { BirInvoiceSchema, type BirInvoice } from "@repo/shared";
import { CryptoService } from "../crypto.service";
import { InvoicesService, type CsvJobData } from "../invoices.service";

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
  errors: Array<{ row: number; error: string }>;
}

@Processor("csv-queue")
export class CsvProcessor extends WorkerHost {
  private readonly logger = new Logger(CsvProcessor.name);
  private readonly BATCH_SIZE = 100;

  constructor(
    private cryptoService: CryptoService,
    private invoicesService: InvoicesService,
  ) {
    super();
  }

  async process(job: Job<CsvJobData>): Promise<ProcessingResult> {
    const { filePath, originalName } = job.data;
    this.logger.log(`Processing CSV file: ${originalName} (Job ${job.id})`);

    const result: ProcessingResult = {
      totalRows: 0,
      validRows: 0,
      invalidRows: 0,
      insertedCount: 0,
      errors: [],
    };

    const batch: Array<{ invoice: BirInvoice; jwsSignature: string }> = [];

    return new Promise((resolve, reject) => {
      const stream = fs.createReadStream(filePath);

      stream
        .pipe(csvParser())
        .on("data", async (row: CsvRow) => {
          result.totalRows++;

          // Pause stream to handle async operations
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
            const jwsSignature =
              await this.cryptoService.signPayload(validInvoice);

            batch.push({ invoice: validInvoice, jwsSignature });
            result.validRows++;

            // Batch insert when batch is full
            if (batch.length >= this.BATCH_SIZE) {
              const inserted = await this.invoicesService.batchInsertInvoices([
                ...batch,
              ]);
              result.insertedCount += inserted;
              batch.length = 0; // Clear batch
            }

            // Update job progress
            const progress = Math.round(
              (result.totalRows / (result.totalRows + 100)) * 100,
            );
            await job.updateProgress(progress);
          } catch (error) {
            result.invalidRows++;
            result.errors.push({
              row: result.totalRows,
              error: error instanceof Error ? error.message : "Unknown error",
            });

            this.logger.warn(
              `Row ${result.totalRows} failed: ${error instanceof Error ? error.message : "Unknown error"}`,
            );
          }

          stream.resume();
        })
        .on("end", async () => {
          try {
            // Insert remaining batch
            if (batch.length > 0) {
              const inserted =
                await this.invoicesService.batchInsertInvoices(batch);
              result.insertedCount += inserted;
            }

            // Clean up uploaded file
            fs.unlink(filePath, (err) => {
              if (err)
                this.logger.warn(`Failed to delete temp file: ${filePath}`);
            });

            this.logger.log(
              `CSV processing complete: ${result.validRows}/${result.totalRows} valid rows, ${result.insertedCount} inserted`,
            );

            resolve(result);
          } catch (error) {
            reject(error);
          }
        })
        .on("error", (error) => {
          this.logger.error(`CSV parsing error: ${error.message}`);
          reject(error);
        });
    });
  }

  @OnWorkerEvent("completed")
  onCompleted(job: Job<CsvJobData>) {
    this.logger.log(`Job ${job.id} completed for file: ${job.data.originalName}`);
  }

  @OnWorkerEvent("failed")
  onFailed(job: Job<CsvJobData>, error: Error) {
    this.logger.error(
      `Job ${job.id} failed for file: ${job.data.originalName}`,
      error.stack,
    );
  }
}

