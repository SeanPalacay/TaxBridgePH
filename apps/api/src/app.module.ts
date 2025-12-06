import { Module } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { BullModule } from "@nestjs/bullmq";
import { ScheduleModule } from "@nestjs/schedule";
import { AppController } from "./app.controller";
import { AppService } from "./app.service";
import { DatabaseModule } from "./database/database.module";
import { AuthModule } from "./auth/auth.module";
import { InvoicesModule } from "./invoices/invoices.module";
import { SigningKeysModule } from "./signing-keys/signing-keys.module";
import { UploadModule } from "./upload/upload.module";
import { AuditModule } from "./audit/audit.module";
import { SettingsModule } from "./settings/settings.module";
import { BirModule } from "./bir/bir.module";
import { NotificationsModule } from "./notifications/notifications.module";
import { QueueModule } from "./queue/queue.module";
import { TenantsModule } from "./tenants/tenants.module";
import { ApiKeysModule } from "./api-keys/api-keys.module";

@Module({
  imports: [
    // Configuration
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [".env.local", ".env"],
    }),

    // Scheduled tasks (cron jobs)
    ScheduleModule.forRoot(),

    // BullMQ - Queue system for background jobs
    BullModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        connection: {
          url: configService.get<string>("REDIS_URL", "redis://localhost:6379"),
        },
        defaultJobOptions: {
          removeOnComplete: { age: 3600, count: 100 }, // Keep completed jobs for 1 hour
          removeOnFail: { age: 86400, count: 1000 }, // Keep failed jobs for 24 hours
        },
      }),
    }),

    // Register BullMQ queues
    BullModule.registerQueue(
      { name: "csv-queue" },                // CSV processing
      { name: "bir-transmission" },         // BIR API submissions
      { name: "email-notifications" },      // Email delivery
    ),

    // Application modules
    DatabaseModule,
    AuthModule,
    InvoicesModule,
    SigningKeysModule,
    UploadModule,
    AuditModule,
    SettingsModule,
    BirModule,
    NotificationsModule,
    QueueModule,
    TenantsModule,
    ApiKeysModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
