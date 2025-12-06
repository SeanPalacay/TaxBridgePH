import { z } from "zod";

// BIR Invoice Schema (Zod validation)
export const BirInvoiceSchema = z.object({
  invoiceNumber: z.string().max(50),
  issueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD"),
  sellerTin: z.string().length(12, "TIN must be 12 digits"),
  sellerName: z.string().max(200),
  buyerTin: z.string().length(12, "TIN must be 12 digits"),
  buyerName: z.string().max(200),
  amount: z.string().regex(/^\d+\.\d{2}$/, "Amount must have 2 decimal places"),
  vat: z.string().regex(/^\d+\.\d{2}$/, "VAT must have 2 decimal places"),
  total: z.string().regex(/^\d+\.\d{2}$/, "Total must have 2 decimal places"),
  taxCode: z.enum(["V01", "V02", "E01"]),
  branchCode: z.string().max(10).optional(),
});

export type BirInvoice = z.infer<typeof BirInvoiceSchema>;

// Invoice DTOs
export interface InvoiceDto {
  id: string;
  tenantId: string;
  invoiceNumber: string;
  issueDate: string;
  sellerTin: string;
  sellerName: string;
  buyerTin: string;
  buyerName: string;
  amount: string;
  vat: string;
  total: string;
  taxCode: string;
  branchCode?: string;
  status: string;
  birStatus: string;
  jwsPayload?: string;
  documentId?: string;
  errorCode?: string;
  errorMessage?: string;
  transmittedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface FilterInvoicesDto {
  status?: string[];
  birStatus?: string[];
  dateFrom?: string;
  dateTo?: string;
  search?: string;
  page?: number;
  limit?: number;
}

export interface PaginatedInvoicesDto {
  data: InvoiceDto[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface ComplianceKPIsDto {
  pending: number;
  approaching: number;
  overdue: number;
  rejected: number;
}

export interface DeadlineAlertDto {
  id: string;
  invoiceNumber: string;
  issueDate: string;
  hoursSinceIssue: number;
  status: string;
}

export interface QuickTransmitResponseDto {
  queued: number;
  message: string;
}

export interface ErrorInvoiceDto extends InvoiceDto {
  errorCode: string;
  errorMessage: string;
}

export interface ResignInvoiceResponseDto {
  success: boolean;
  message: string;
  newJwsPayload?: string;
}

export interface MarkDuplicateResponseDto {
  success: boolean;
  message: string;
}

export interface ForceRetryResponseDto {
  success: boolean;
  message: string;
  jobId?: string;
}

export interface BulkResignRequestDto {
  invoiceIds: string[];
}

export interface BulkResignResponseDto {
  totalRequested: number;
  successCount: number;
  failureCount: number;
  errors: Array<{ invoiceId: string; error: string }>;
}

