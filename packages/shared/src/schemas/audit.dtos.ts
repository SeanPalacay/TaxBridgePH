export interface AuditLogDto {
  id: string;
  tenantId: string;
  userId: string;
  action: string;
  invoiceId?: string;
  oldState?: Record<string, any>;
  newState?: Record<string, any>;
  metadata?: Record<string, any>;
  ipAddress?: string;
  userAgent?: string;
  createdAt: Date;
}

export interface FilterAuditLogsDto {
  userId?: string;
  action?: string;
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  limit?: number;
}

export interface PaginatedAuditLogsDto {
  data: AuditLogDto[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface ExportAuditReportDto {
  dateFrom: string;
  dateTo: string;
  format: "pdf" | "csv";
}

export interface RequestArchiveDto {
  year: string;
  quarter?: string;
}

export interface RequestArchiveResponseDto {
  requestId: string;
  status: string;
  message: string;
  estimatedCompletionTime?: string;
}

export interface ArchiveStatusDto {
  requestId: string;
  status: "pending" | "in_progress" | "available" | "failed";
  progress?: number;
  downloadUrl?: string;
  expiresAt?: Date;
  errorMessage?: string;
}

export interface ArchiveRequestDto {
  id: string;
  tenantId: string;
  userId: string;
  year: string;
  quarter?: string;
  status: string;
  s3Key?: string;
  downloadUrl?: string;
  progress: number;
  requestedAt: Date;
  completedAt?: Date;
  expiresAt?: Date;
}

