import { Module } from "@nestjs/common";
import { BullModule } from "@nestjs/bullmq";
import { NotificationsService } from "./notifications.service";
import { EmailProcessor } from "./email.processor";
import { NotificationsController } from "./notifications.controller";

@Module({
  imports: [
    BullModule.registerQueue({
      name: "email-notifications",
      defaultJobOptions: {
        attempts: 3,
        backoff: {
          type: "exponential",
          delay: 5000,
        },
        removeOnComplete: {
          age: 86400, // Keep for 24 hours
          count: 500,
        },
        removeOnFail: {
          age: 604800, // Keep failures for 7 days
          count: 1000,
        },
      },
    }),
  ],
  controllers: [NotificationsController],
  providers: [NotificationsService, EmailProcessor],
  exports: [NotificationsService],
})
export class NotificationsModule {}

