export interface RequestUploadUrlRequestDto {
  fileName: string;
  fileSize: number;
  contentType: string;
}

export interface RequestUploadUrlResponseDto {
  uploadUrl: string;
  fileKey: string;
  expiresIn: number;
}

export interface TriggerCsvProcessingRequestDto {
  fileKey: string;
}

export interface TriggerCsvProcessingResponseDto {
  jobId: string;
  message: string;
}

export interface UploadJobDto {
  id: string;
  tenantId: string;
  fileKey: string;
  fileName: string;
  status: string;
  totalRows: number;
  processedRows: number;
  successCount: number;
  errorCount: number;
  errorReportUrl?: string;
  startedAt?: Date;
  completedAt?: Date;
  createdAt: Date;
}

export interface RetryErrorsRequestDto {
  jobId: string;
}

export interface RetryErrorsResponseDto {
  newJobId: string;
  message: string;
}

export interface QueueStatsDto {
  waiting: number;
  active: number;
  completed: number;
  failed: number;
  delayed: number;
  paused: number;
}

