import { Module } from "@nestjs/common";
import { BullModule } from "@nestjs/bullmq";
import { QueueController } from "./queue.controller";
import { QueueService } from "./queue.service";

@Module({
  imports: [
    BullModule.registerQueue(
      { name: "csv-queue" },
      { name: "bir-transmission" },
      { name: "email-notifications" },
    ),
  ],
  controllers: [QueueController],
  providers: [QueueService],
  exports: [QueueService],
})
export class QueueModule {}

