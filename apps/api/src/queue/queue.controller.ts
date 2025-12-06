import {
  Controller,
  Get,
  Post,
  Delete,
  Param,
  Query,
  UseGuards,
  BadRequestException,
} from "@nestjs/common";
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from "@nestjs/swagger";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { RolesGuard } from "../auth/guards/roles.guard";
import { Roles } from "../auth/decorators/roles.decorator";
import { QueueService, QueueStats, JobInfo } from "./queue.service";

@ApiTags("Queue")
@ApiBearerAuth()
@Controller("queue")
@UseGuards(JwtAuthGuard, RolesGuard)
export class QueueController {
  constructor(private queueService: QueueService) {}

  @Get()
  @Roles("admin", "manager")
  @ApiOperation({ summary: "Get all queue statistics" })
  async getAllStats(): Promise<{ queues: QueueStats[] }> {
    const stats = await this.queueService.getAllQueueStats();
    return { queues: stats };
  }

  @Get(":name/stats")
  @Roles("admin", "manager")
  @ApiOperation({ summary: "Get statistics for a specific queue" })
  async getQueueStats(@Param("name") name: string): Promise<QueueStats> {
    try {
      return await this.queueService.getQueueStats(name);
    } catch (error) {
      throw new BadRequestException(error.message);
    }
  }

  @Get(":name/jobs")
  @Roles("admin", "manager")
  @ApiOperation({ summary: "Get jobs from a specific queue" })
  @ApiQuery({ name: "status", enum: ["waiting", "active", "completed", "failed", "delayed"] })
  @ApiQuery({ name: "limit", required: false, type: Number })
  async getJobs(
    @Param("name") name: string,
    @Query("status") status: "waiting" | "active" | "completed" | "failed" | "delayed",
    @Query("limit") limit?: string,
  ): Promise<{ jobs: JobInfo[] }> {
    try {
      const jobs = await this.queueService.getJobs(
        name,
        status,
        limit ? parseInt(limit, 10) : 50,
      );
      return { jobs };
    } catch (error) {
      throw new BadRequestException(error.message);
    }
  }

  @Post(":name/jobs/:jobId/retry")
  @Roles("admin", "manager")
  @ApiOperation({ summary: "Retry a failed job" })
  async retryJob(@Param("name") name: string, @Param("jobId") jobId: string) {
    try {
      await this.queueService.retryJob(name, jobId);
      return { success: true, message: `Job ${jobId} queued for retry` };
    } catch (error) {
      throw new BadRequestException(error.message);
    }
  }

  @Delete(":name/jobs/:jobId")
  @Roles("admin")
  @ApiOperation({ summary: "Remove a job from the queue" })
  async removeJob(@Param("name") name: string, @Param("jobId") jobId: string) {
    try {
      await this.queueService.removeJob(name, jobId);
      return { success: true, message: `Job ${jobId} removed` };
    } catch (error) {
      throw new BadRequestException(error.message);
    }
  }

  @Post(":name/clean/completed")
  @Roles("admin")
  @ApiOperation({ summary: "Clean completed jobs (older than 1 hour)" })
  async cleanCompleted(@Param("name") name: string) {
    try {
      const cleaned = await this.queueService.cleanCompleted(name);
      return { success: true, cleaned: cleaned.length };
    } catch (error) {
      throw new BadRequestException(error.message);
    }
  }

  @Post(":name/clean/failed")
  @Roles("admin")
  @ApiOperation({ summary: "Clean failed jobs (older than 1 hour)" })
  async cleanFailed(@Param("name") name: string) {
    try {
      const cleaned = await this.queueService.cleanFailed(name);
      return { success: true, cleaned: cleaned.length };
    } catch (error) {
      throw new BadRequestException(error.message);
    }
  }

  @Post(":name/pause")
  @Roles("admin")
  @ApiOperation({ summary: "Pause a queue" })
  async pauseQueue(@Param("name") name: string) {
    try {
      await this.queueService.pauseQueue(name);
      return { success: true, message: `Queue ${name} paused` };
    } catch (error) {
      throw new BadRequestException(error.message);
    }
  }

  @Post(":name/resume")
  @Roles("admin")
  @ApiOperation({ summary: "Resume a paused queue" })
  async resumeQueue(@Param("name") name: string) {
    try {
      await this.queueService.resumeQueue(name);
      return { success: true, message: `Queue ${name} resumed` };
    } catch (error) {
      throw new BadRequestException(error.message);
    }
  }
}

