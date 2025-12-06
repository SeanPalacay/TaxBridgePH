import { z } from "zod";

// TIN validation: 9-12 digits
const tinRegex = /^[0-9]{9,12}$/;

// Invoice item schema
export const BirInvoiceItemSchema = z.object({
  description: z.string().min(1),
  quantity: z.string().regex(/^\d+(\.\d+)?$/, "Must be a valid number"),
  unitPrice: z.string().regex(/^\d+(\.\d{1,2})?$/, "Must be a valid decimal with max 2 decimal places"),
  amount: z.string().regex(/^\d+(\.\d{1,2})?$/, "Must be a valid decimal with max 2 decimal places"),
  vat: z.string().regex(/^\d+(\.\d{1,2})?$/, "Must be a valid decimal with max 2 decimal places").optional(),
});

// Main BIR Invoice schema
export const BirInvoiceSchema = z.object({
  invoiceNumber: z.string().min(1),
  issueDate: z.string().datetime({ message: "Must be a valid ISO 8601 date string" }),
  sellerTin: z.string().regex(tinRegex, "Seller TIN must be 9-12 digits"),
  buyerTin: z.string().regex(tinRegex, "Buyer TIN must be 9-12 digits"),
  items: z.array(BirInvoiceItemSchema).min(1, "At least one item is required"),
  totalAmount: z.string().regex(/^\d+(\.\d{1,2})?$/, "Must be a valid decimal with max 2 decimal places"),
});

// Export inferred TypeScript type
export type BirInvoiceDto = z.infer<typeof BirInvoiceSchema>;
export type BirInvoiceItemDto = z.infer<typeof BirInvoiceItemSchema>;

