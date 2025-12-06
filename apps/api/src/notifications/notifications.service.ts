import { Injectable, Inject, Logger } from "@nestjs/common";
import { InjectQueue } from "@nestjs/bullmq";
import { Queue } from "bullmq";
import { notifications, users } from "@repo/db";
import { eq, and, desc } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as schema from "@repo/db";

export type NotificationType = 
  | "deadline_warning"
  | "deadline_critical"
  | "transmission_failed"
  | "duplicate_error"
  | "key_expiry"
  | "bulk_upload_complete"
  | "user_invited";

export interface CreateNotificationDto {
  tenantId: string;
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  invoiceId?: string;
  signingKeyId?: string;
  actionUrl?: string;
  actionLabel?: string;
  metadata?: Record<string, any>;
}

export interface SendEmailDto {
  type: NotificationType;
  to: string;
  data: Record<string, any>;
  priority?: "high" | "normal" | "low";
}

/**
 * Notifications Service
 * Handles in-app notifications and email queueing
 */
@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    @Inject("DB") private db: PostgresJsDatabase<typeof schema>,
    @InjectQueue("email-notifications") private emailQueue: Queue,
  ) {}

  /**
   * Create an in-app notification
   */
  async createNotification(dto: CreateNotificationDto) {
    const [notification] = await this.db
      .insert(notifications)
      .values({
        tenantId: dto.tenantId,
        userId: dto.userId,
        type: dto.type,
        title: dto.title,
        message: dto.message,
        invoiceId: dto.invoiceId,
        signingKeyId: dto.signingKeyId,
        actionUrl: dto.actionUrl,
        actionLabel: dto.actionLabel,
        metadata: dto.metadata,
      })
      .returning();

    return notification;
  }

  /**
   * Create notifications for all admin users in a tenant
   */
  async notifyTenantAdmins(
    tenantId: string,
    notification: Omit<CreateNotificationDto, "tenantId" | "userId">,
  ) {
    const adminUsers = await this.db
      .select()
      .from(users)
      .where(
        and(
          eq(users.tenantId, tenantId),
          eq(users.role, "admin"),
        ),
      );

    const created = [];
    for (const admin of adminUsers) {
      const notif = await this.createNotification({
        ...notification,
        tenantId,
        userId: admin.id,
      });
      created.push(notif);
    }

    return created;
  }

  /**
   * Queue an email for delivery
   */
  async queueEmail(dto: SendEmailDto) {
    const priority = dto.priority === "high" ? 1 : dto.priority === "low" ? 10 : 5;

    const job = await this.emailQueue.add(
      "send-email",
      {
        type: dto.type,
        to: dto.to,
        data: dto.data,
      },
      {
        priority,
      },
    );

    this.logger.log(`Queued email to ${dto.to} (job: ${job.id})`);
    return job.id;
  }

  /**
   * Queue email to all tenant admins
   */
  async emailTenantAdmins(
    tenantId: string,
    emailData: Omit<SendEmailDto, "to">,
  ) {
    const adminUsers = await this.db
      .select()
      .from(users)
      .where(
        and(
          eq(users.tenantId, tenantId),
          eq(users.role, "admin"),
        ),
      );

    const jobIds = [];
    for (const admin of adminUsers) {
      const jobId = await this.queueEmail({
        ...emailData,
        to: admin.email,
      });
      jobIds.push(jobId);
    }

    return jobIds;
  }

  /**
   * Get notifications for a user
   */
  async getUserNotifications(userId: string, limit = 20) {
    return this.db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, userId))
      .orderBy(desc(notifications.createdAt))
      .limit(limit);
  }

  /**
   * Get unread notification count
   */
  async getUnreadCount(userId: string): Promise<number> {
    const result = await this.db
      .select({ count: schema.sql<number>`count(*)::int` })
      .from(notifications)
      .where(
        and(
          eq(notifications.userId, userId),
          eq(notifications.isRead, "false"),
        ),
      );

    return result[0]?.count || 0;
  }

  /**
   * Mark notification as read
   */
  async markAsRead(notificationId: string, userId: string) {
    await this.db
      .update(notifications)
      .set({
        isRead: "true",
        readAt: new Date(),
      })
      .where(
        and(
          eq(notifications.id, notificationId),
          eq(notifications.userId, userId),
        ),
      );
  }

  /**
   * Mark all notifications as read for a user
   */
  async markAllAsRead(userId: string) {
    await this.db
      .update(notifications)
      .set({
        isRead: "true",
        readAt: new Date(),
      })
      .where(
        and(
          eq(notifications.userId, userId),
          eq(notifications.isRead, "false"),
        ),
      );
  }
}

