import { Module } from "@nestjs/common";
import { AuditController, ArchiveController } from "./audit.controller";
import { AuditService } from "./audit.service";
import { ArchiveService } from "./archive.service";
import { DatabaseModule } from "../database/database.module";
import { ConfigModule } from "@nestjs/config";

@Module({
  imports: [DatabaseModule, ConfigModule],
  controllers: [AuditController, ArchiveController],
  providers: [AuditService, ArchiveService],
  exports: [AuditService, ArchiveService],
})
export class AuditModule {}

