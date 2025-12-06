import { Module } from "@nestjs/common";
import { BullModule } from "@nestjs/bullmq";
import { InvoicesController } from "./invoices.controller";
import { InvoicesService } from "./invoices.service";
import { CryptoService } from "./crypto.service";
import { CsvProcessorV2 } from "./processors/csv.processor-v2";
import { BirTransmissionProcessor } from "./processors/bir-transmission.processor";
import { WatchdogService } from "./watchdog.service";
import { BirModule } from "../bir/bir.module";

@Module({
  imports: [
    // CSV Processing Queue
    BullModule.registerQueue({
      name: "csv-queue",
      defaultJobOptions: {
        attempts: 3,
        backoff: {
          type: "exponential",
          delay: 1000,
        },
      },
    }),
    // BIR Transmission Queue
    BullModule.registerQueue({
      name: "bir-transmission",
      defaultJobOptions: {
        attempts: 3,
        backoff: {
          type: "exponential",
          delay: 2000,
        },
        removeOnComplete: {
          age: 3600,
          count: 100,
        },
        removeOnFail: {
          age: 86400,
          count: 1000,
        },
      },
    }),
    // Email Notifications Queue (for watchdog alerts)
    BullModule.registerQueue({
      name: "email-notifications",
    }),
    // BIR API Module
    BirModule,
  ],
  controllers: [InvoicesController],
  providers: [
    InvoicesService,
    CryptoService,
    CsvProcessorV2,
    BirTransmissionProcessor,
    WatchdogService,
  ],
  exports: [InvoicesService, CryptoService, WatchdogService],
})
export class InvoicesModule {}
