import { Injectable } from "@nestjs/common";
import { InjectQueue } from "@nestjs/bullmq";
import { Queue, Job } from "bullmq";

export interface QueueStats {
  name: string;
  waiting: number;
  active: number;
  completed: number;
  failed: number;
  delayed: number;
  paused: boolean;
}

export interface JobInfo {
  id: string;
  name: string;
  data: Record<string, any>;
  progress: number;
  attemptsMade: number;
  failedReason?: string;
  processedOn?: number;
  finishedOn?: number;
  timestamp: number;
  state: string;
}

@Injectable()
export class QueueService {
  constructor(
    @InjectQueue("csv-queue") private csvQueue: Queue,
    @InjectQueue("bir-transmission") private birQueue: Queue,
    @InjectQueue("email-notifications") private emailQueue: Queue,
  ) {}

  /**
   * Get all queue statistics
   */
  async getAllQueueStats(): Promise<QueueStats[]> {
    const queues = [
      { queue: this.csvQueue, name: "csv-queue" },
      { queue: this.birQueue, name: "bir-transmission" },
      { queue: this.emailQueue, name: "email-notifications" },
    ];

    const stats = await Promise.all(
      queues.map(async ({ queue, name }) => {
        const [waiting, active, completed, failed, delayed, paused] = await Promise.all([
          queue.getWaitingCount(),
          queue.getActiveCount(),
          queue.getCompletedCount(),
          queue.getFailedCount(),
          queue.getDelayedCount(),
          queue.isPaused(),
        ]);

        return {
          name,
          waiting,
          active,
          completed,
          failed,
          delayed,
          paused,
        };
      }),
    );

    return stats;
  }

  /**
   * Get stats for a specific queue
   */
  async getQueueStats(queueName: string): Promise<QueueStats> {
    const queue = this.getQueueByName(queueName);

    const [waiting, active, completed, failed, delayed, paused] = await Promise.all([
      queue.getWaitingCount(),
      queue.getActiveCount(),
      queue.getCompletedCount(),
      queue.getFailedCount(),
      queue.getDelayedCount(),
      queue.isPaused(),
    ]);

    return {
      name: queueName,
      waiting,
      active,
      completed,
      failed,
      delayed,
      paused,
    };
  }

  /**
   * Get jobs from a specific queue
   */
  async getJobs(
    queueName: string,
    status: "waiting" | "active" | "completed" | "failed" | "delayed",
    limit = 50,
  ): Promise<JobInfo[]> {
    const queue = this.getQueueByName(queueName);

    let jobs: Job[];
    switch (status) {
      case "waiting":
        jobs = await queue.getWaiting(0, limit);
        break;
      case "active":
        jobs = await queue.getActive(0, limit);
        break;
      case "completed":
        jobs = await queue.getCompleted(0, limit);
        break;
      case "failed":
        jobs = await queue.getFailed(0, limit);
        break;
      case "delayed":
        jobs = await queue.getDelayed(0, limit);
        break;
      default:
        jobs = [];
    }

    return jobs.map((job) => this.mapJobToInfo(job, status));
  }

  /**
   * Retry a failed job
   */
  async retryJob(queueName: string, jobId: string): Promise<void> {
    const queue = this.getQueueByName(queueName);
    const job = await queue.getJob(jobId);

    if (!job) {
      throw new Error(`Job ${jobId} not found in queue ${queueName}`);
    }

    await job.retry();
  }

  /**
   * Remove a job from the queue
   */
  async removeJob(queueName: string, jobId: string): Promise<void> {
    const queue = this.getQueueByName(queueName);
    const job = await queue.getJob(jobId);

    if (!job) {
      throw new Error(`Job ${jobId} not found in queue ${queueName}`);
    }

    await job.remove();
  }

  /**
   * Clean completed jobs
   */
  async cleanCompleted(queueName: string, grace = 3600000): Promise<string[]> {
    const queue = this.getQueueByName(queueName);
    const jobIds = await queue.clean(grace, 100, "completed");
    return jobIds as string[];
  }

  /**
   * Clean failed jobs
   */
  async cleanFailed(queueName: string, grace = 3600000): Promise<string[]> {
    const queue = this.getQueueByName(queueName);
    const jobIds = await queue.clean(grace, 100, "failed");
    return jobIds as string[];
  }

  /**
   * Pause a queue
   */
  async pauseQueue(queueName: string): Promise<void> {
    const queue = this.getQueueByName(queueName);
    await queue.pause();
  }

  /**
   * Resume a queue
   */
  async resumeQueue(queueName: string): Promise<void> {
    const queue = this.getQueueByName(queueName);
    await queue.resume();
  }

  /**
   * Get queue by name
   */
  private getQueueByName(name: string): Queue {
    switch (name) {
      case "csv-queue":
        return this.csvQueue;
      case "bir-transmission":
        return this.birQueue;
      case "email-notifications":
        return this.emailQueue;
      default:
        throw new Error(`Unknown queue: ${name}`);
    }
  }

  /**
   * Map BullMQ Job to JobInfo
   */
  private mapJobToInfo(job: Job, state: string): JobInfo {
    return {
      id: job.id || "",
      name: job.name,
      data: job.data,
      progress: typeof job.progress === "number" ? job.progress : 0,
      attemptsMade: job.attemptsMade,
      failedReason: job.failedReason,
      processedOn: job.processedOn,
      finishedOn: job.finishedOn,
      timestamp: job.timestamp,
      state,
    };
  }
}

