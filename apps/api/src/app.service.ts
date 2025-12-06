import { Injectable } from "@nestjs/common";
import type { BirInvoice } from "@repo/shared";

@Injectable()
export class AppService {
  getHello(): string {
    return "TaxBridge PH API";
  }

  // Verify BirInvoiceDto import works
  validateInvoice(_invoice: BirInvoice): boolean {
    return true;
  }
}

