import { z } from "zod";

// Upload job status enum
export const UploadJobStatusSchema = z.enum([
  "PENDING",
  "PROCESSING",
  "COMPLETED",
  "FAILED",
]);

// Upload job DTO
export const UploadJobSchema = z.object({
  id: z.string().uuid(),
  bullmqJobId: z.string(),
  fileKey: z.string(),
  fileName: z.string(),
  status: UploadJobStatusSchema,
  totalRows: z.string().nullable(),
  processedRows: z.string(),
  validRows: z.string(),
  invalidRows: z.string(),
  insertedCount: z.string(),
  errorReportUrl: z.string().url().nullable(),
  errors: z
    .array(
      z.object({
        row: z.number(),
        error: z.string(),
        rawData: z.record(z.string()),
      }),
    )
    .nullable(),
  startedAt: z.string().datetime().nullable(),
  completedAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

// Request pre-signed URL for upload
export const RequestUploadUrlRequestSchema = z.object({
  fileName: z.string().min(1),
  fileSize: z.number().positive(),
  contentType: z.string().default("text/csv"),
});

export const RequestUploadUrlResponseSchema = z.object({
  uploadUrl: z.string().url(),
  fileKey: z.string(),
  expiresIn: z.number(),
});

// Trigger CSV processing
export const TriggerCsvProcessingRequestSchema = z.object({
  fileKey: z.string().min(1),
});

export const TriggerCsvProcessingResponseSchema = z.object({
  jobId: z.string().uuid(),
  bullmqJobId: z.string(),
});

// Retry errors request
export const RetryErrorsRequestSchema = z.object({
  jobId: z.string().uuid(),
});

// Export inferred types
export type UploadJobDto = z.infer<typeof UploadJobSchema>;
export type UploadJobStatus = z.infer<typeof UploadJobStatusSchema>;
export type RequestUploadUrlRequestDto = z.infer<typeof RequestUploadUrlRequestSchema>;
export type RequestUploadUrlResponseDto = z.infer<typeof RequestUploadUrlResponseSchema>;
export type TriggerCsvProcessingRequestDto = z.infer<typeof TriggerCsvProcessingRequestSchema>;
export type TriggerCsvProcessingResponseDto = z.infer<typeof TriggerCsvProcessingResponseSchema>;
export type RetryErrorsRequestDto = z.infer<typeof RetryErrorsRequestSchema>;



