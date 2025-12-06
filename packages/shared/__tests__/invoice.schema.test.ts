import { describe, it, expect } from "vitest";
import { BirInvoiceSchema } from "../src/schemas/invoice.schema";

describe("BirInvoiceSchema", () => {
  describe("Valid Inputs", () => {
    it("should accept a valid invoice", () => {
      const validInvoice = {
        invoiceNumber: "INV-2025-001",
        issueDate: "2025-01-15",
        sellerTin: "123456789012",
        sellerName: "Test Seller Inc.",
        buyerTin: "987654321098",
        buyerName: "Test Buyer Corp.",
        amount: "10000.00",
        vat: "1200.00",
        total: "11200.00",
        taxCode: "V01",
      };

      const result = BirInvoiceSchema.safeParse(validInvoice);
      expect(result.success).toBe(true);
    });

    it("should accept invoice with optional branchCode", () => {
      const invoice = {
        invoiceNumber: "INV-2025-002",
        issueDate: "2025-01-15",
        sellerTin: "123456789012",
        sellerName: "Test Seller Inc.",
        buyerTin: "987654321098",
        buyerName: "Test Buyer Corp.",
        amount: "5000.00",
        vat: "600.00",
        total: "5600.00",
        taxCode: "V02",
        branchCode: "001",
      };

      const result = BirInvoiceSchema.safeParse(invoice);
      expect(result.success).toBe(true);
    });

    it("should accept all valid tax codes", () => {
      const taxCodes = ["V01", "V02", "E01"];
      
      for (const taxCode of taxCodes) {
        const invoice = {
          invoiceNumber: `INV-${taxCode}`,
          issueDate: "2025-01-15",
          sellerTin: "123456789012",
          sellerName: "Test Seller",
          buyerTin: "987654321098",
          buyerName: "Test Buyer",
          amount: "1000.00",
          vat: "120.00",
          total: "1120.00",
          taxCode,
        };

        const result = BirInvoiceSchema.safeParse(invoice);
        expect(result.success).toBe(true);
      }
    });
  });

  describe("Invalid Inputs", () => {
    it("should reject empty invoice number", () => {
      const invoice = {
        invoiceNumber: "",
        issueDate: "2025-01-15",
        sellerTin: "123456789012",
        sellerName: "Test Seller",
        buyerTin: "987654321098",
        buyerName: "Test Buyer",
        amount: "1000.00",
        vat: "120.00",
        total: "1120.00",
        taxCode: "V01",
      };

      const result = BirInvoiceSchema.safeParse(invoice);
      expect(result.success).toBe(false);
    });

    it("should reject invalid date format", () => {
      const invoice = {
        invoiceNumber: "INV-001",
        issueDate: "01-15-2025", // Wrong format
        sellerTin: "123456789012",
        sellerName: "Test Seller",
        buyerTin: "987654321098",
        buyerName: "Test Buyer",
        amount: "1000.00",
        vat: "120.00",
        total: "1120.00",
        taxCode: "V01",
      };

      const result = BirInvoiceSchema.safeParse(invoice);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0].path).toContain("issueDate");
      }
    });

    it("should reject TIN with wrong length", () => {
      const invoice = {
        invoiceNumber: "INV-001",
        issueDate: "2025-01-15",
        sellerTin: "12345", // Too short
        sellerName: "Test Seller",
        buyerTin: "987654321098",
        buyerName: "Test Buyer",
        amount: "1000.00",
        vat: "120.00",
        total: "1120.00",
        taxCode: "V01",
      };

      const result = BirInvoiceSchema.safeParse(invoice);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0].path).toContain("sellerTin");
      }
    });

    it("should reject amount without 2 decimal places", () => {
      const invoice = {
        invoiceNumber: "INV-001",
        issueDate: "2025-01-15",
        sellerTin: "123456789012",
        sellerName: "Test Seller",
        buyerTin: "987654321098",
        buyerName: "Test Buyer",
        amount: "1000", // Missing decimals
        vat: "120.00",
        total: "1120.00",
        taxCode: "V01",
      };

      const result = BirInvoiceSchema.safeParse(invoice);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0].path).toContain("amount");
      }
    });

    it("should reject invalid tax code", () => {
      const invoice = {
        invoiceNumber: "INV-001",
        issueDate: "2025-01-15",
        sellerTin: "123456789012",
        sellerName: "Test Seller",
        buyerTin: "987654321098",
        buyerName: "Test Buyer",
        amount: "1000.00",
        vat: "120.00",
        total: "1120.00",
        taxCode: "INVALID", // Invalid tax code
      };

      const result = BirInvoiceSchema.safeParse(invoice);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0].path).toContain("taxCode");
      }
    });

    it("should reject invoice number exceeding max length", () => {
      const invoice = {
        invoiceNumber: "A".repeat(51), // Exceeds 50 char limit
        issueDate: "2025-01-15",
        sellerTin: "123456789012",
        sellerName: "Test Seller",
        buyerTin: "987654321098",
        buyerName: "Test Buyer",
        amount: "1000.00",
        vat: "120.00",
        total: "1120.00",
        taxCode: "V01",
      };

      const result = BirInvoiceSchema.safeParse(invoice);
      expect(result.success).toBe(false);
    });
  });

  describe("Edge Cases", () => {
    it("should accept minimum valid amounts", () => {
      const invoice = {
        invoiceNumber: "INV-MIN",
        issueDate: "2025-01-01",
        sellerTin: "000000000000",
        sellerName: "A",
        buyerTin: "000000000000",
        buyerName: "B",
        amount: "0.01",
        vat: "0.00",
        total: "0.01",
        taxCode: "V01",
      };

      const result = BirInvoiceSchema.safeParse(invoice);
      expect(result.success).toBe(true);
    });

    it("should accept large amounts", () => {
      const invoice = {
        invoiceNumber: "INV-LARGE",
        issueDate: "2025-12-31",
        sellerTin: "999999999999",
        sellerName: "Large Corp",
        buyerTin: "999999999999",
        buyerName: "Big Buyer",
        amount: "9999999999.99",
        vat: "1199999999.99",
        total: "11199999999.98",
        taxCode: "V01",
      };

      const result = BirInvoiceSchema.safeParse(invoice);
      expect(result.success).toBe(true);
    });
  });
});

