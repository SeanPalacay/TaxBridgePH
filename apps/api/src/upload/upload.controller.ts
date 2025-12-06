import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  UseGuards,
  Request,
} from "@nestjs/common";
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiBody,
} from "@nestjs/swagger";
import { UploadService } from "./upload.service";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import type {
  RequestUploadUrlRequestDto,
  RequestUploadUrlResponseDto,
  TriggerCsvProcessingRequestDto,
  TriggerCsvProcessingResponseDto,
  UploadJobDto,
  RetryErrorsRequestDto,
} from "@repo/shared";

@ApiTags("upload")
@Controller("upload")
@UseGuards(JwtAuthGuard)
@ApiBearerAuth("bearer")
export class UploadController {
  constructor(private uploadService: UploadService) {}

  @Post("csv")
  @ApiOperation({ summary: "Request pre-signed URL for CSV upload" })
  @ApiBody({
    schema: {
      type: "object",
      properties: {
        fileName: { type: "string" },
        fileSize: { type: "number" },
        contentType: { type: "string", default: "text/csv" },
      },
      required: ["fileName", "fileSize"],
    },
  })
  @ApiResponse({ status: 200, description: "Pre-signed URL generated" })
  async requestUploadUrl(
    @Body() body: RequestUploadUrlRequestDto,
    @Request() req: any,
  ): Promise<RequestUploadUrlResponseDto> {
    const userId = req.user?.userId || "unknown";
    return this.uploadService.requestUploadUrl(body, userId);
  }

  @Post("process-csv")
  @ApiOperation({ summary: "Trigger CSV processing after upload" })
  @ApiBody({
    schema: {
      type: "object",
      properties: {
        fileKey: { type: "string" },
      },
      required: ["fileKey"],
    },
  })
  @ApiResponse({ status: 201, description: "Processing job created" })
  async triggerCsvProcessing(
    @Body() body: TriggerCsvProcessingRequestDto,
    @Request() req: any,
  ): Promise<TriggerCsvProcessingResponseDto> {
    const userId = req.user?.userId || "unknown";
    const tenantId = req.user?.tenantId || "unknown";
    return this.uploadService.triggerCsvProcessing(body, userId, tenantId);
  }

  @Get("jobs/:id")
  @ApiOperation({ summary: "Get job status" })
  @ApiResponse({ status: 200, description: "Job status" })
  @ApiResponse({ status: 404, description: "Job not found" })
  async getJobStatus(@Param("id") id: string): Promise<UploadJobDto> {
    return this.uploadService.getJobStatus(id);
  }

  @Post("retry-errors")
  @ApiOperation({ summary: "Retry processing failed rows" })
  @ApiBody({
    schema: {
      type: "object",
      properties: {
        jobId: { type: "string", format: "uuid" },
      },
      required: ["jobId"],
    },
  })
  @ApiResponse({ status: 201, description: "Retry job created" })
  async retryErrors(
    @Body() body: RetryErrorsRequestDto,
    @Request() req: any,
  ): Promise<TriggerCsvProcessingResponseDto> {
    const tenantId = req.user?.tenantId || "unknown";
    return this.uploadService.retryErrors(body, tenantId);
  }
}



