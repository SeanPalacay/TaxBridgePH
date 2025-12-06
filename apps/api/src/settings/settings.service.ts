import { Injectable, Inject, Logger, NotFoundException } from "@nestjs/common";
import { eq } from "drizzle-orm";
import { userSettings, tenantSettings } from "@repo/db";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as schema from "@repo/db";

@Injectable()
export class SettingsService {
  private readonly logger = new Logger(SettingsService.name);

  constructor(@Inject("DB") private db: PostgresJsDatabase<typeof schema>) {}

  /**
   * Get user settings (create if not exists)
   */
  async getUserSettings(userId: string, tenantId: string) {
    let settings = await this.db.query.userSettings.findFirst({
      where: eq(userSettings.userId, userId),
    });

    if (!settings) {
      // Create default settings
      [settings] = await this.db
        .insert(userSettings)
        .values({
          userId,
          tenantId,
        })
        .returning();
    }

    return {
      id: settings.id,
      userId: settings.userId,
      notifyDeadlineWarning: settings.notifyDeadlineWarning === "true",
      notifyTransmissionFailure: settings.notifyTransmissionFailure === "true",
      notifyKeyExpiry: settings.notifyKeyExpiry === "true",
      notificationChannels: settings.notificationChannels || ["email", "in-app"],
      language: settings.language || "en",
      timezone: settings.timezone || "Asia/Manila",
      preferences: settings.preferences,
      createdAt: settings.createdAt.toISOString(),
      updatedAt: settings.updatedAt.toISOString(),
    };
  }

  /**
   * Update user settings
   */
  async updateUserSettings(
    userId: string,
    updates: {
      notifyDeadlineWarning?: boolean;
      notifyTransmissionFailure?: boolean;
      notifyKeyExpiry?: boolean;
      notificationChannels?: string[];
      language?: string;
      timezone?: string;
      preferences?: Record<string, any>;
    },
  ) {
    const updateData: any = { updatedAt: new Date() };

    if (updates.notifyDeadlineWarning !== undefined) {
      updateData.notifyDeadlineWarning = updates.notifyDeadlineWarning.toString();
    }
    if (updates.notifyTransmissionFailure !== undefined) {
      updateData.notifyTransmissionFailure = updates.notifyTransmissionFailure.toString();
    }
    if (updates.notifyKeyExpiry !== undefined) {
      updateData.notifyKeyExpiry = updates.notifyKeyExpiry.toString();
    }
    if (updates.notificationChannels) {
      updateData.notificationChannels = updates.notificationChannels;
    }
    if (updates.language) {
      updateData.language = updates.language;
    }
    if (updates.timezone) {
      updateData.timezone = updates.timezone;
    }
    if (updates.preferences) {
      updateData.preferences = updates.preferences;
    }

    await this.db
      .update(userSettings)
      .set(updateData)
      .where(eq(userSettings.userId, userId));

    return this.getUserSettings(userId, "default");
  }

  /**
   * Get tenant settings (Tenant Admin only)
   */
  async getTenantSettings(tenantId: string) {
    let settings = await this.db.query.tenantSettings.findFirst({
      where: eq(tenantSettings.tenantId, tenantId),
    });

    if (!settings) {
      // Create default settings
      [settings] = await this.db
        .insert(tenantSettings)
        .values({
          tenantId,
        })
        .returning();
    }

    return {
      id: settings.id,
      tenantId: settings.tenantId,
      defaultBranchCode: settings.defaultBranchCode,
      defaultTaxCode: settings.defaultTaxCode || "V01",
      bullmqConcurrencyLimit: parseInt(settings.bullmqConcurrencyLimit || "10", 10),
      birApiEndpoint: settings.birApiEndpoint,
      birApiKey: settings.birApiKey,
      birSandboxMode: settings.birSandboxMode === "true",
      settings: settings.settings,
      createdAt: settings.createdAt.toISOString(),
      updatedAt: settings.updatedAt.toISOString(),
    };
  }

  /**
   * Update tenant settings (Tenant Admin only)
   */
  async updateTenantSettings(
    tenantId: string,
    updates: {
      defaultBranchCode?: string;
      defaultTaxCode?: string;
      bulkmqConcurrencyLimit?: number;
      birApiEndpoint?: string;
      birApiKey?: string;
      birSandboxMode?: boolean;
      settings?: Record<string, any>;
    },
  ) {
    const updateData: any = { updatedAt: new Date() };

    if (updates.defaultBranchCode) updateData.defaultBranchCode = updates.defaultBranchCode;
    if (updates.defaultTaxCode) updateData.defaultTaxCode = updates.defaultTaxCode;
    if (updates.bulkmqConcurrencyLimit !== undefined) {
      updateData.bulkmqConcurrencyLimit = updates.bulkmqConcurrencyLimit.toString();
    }
    if (updates.birApiEndpoint) updateData.birApiEndpoint = updates.birApiEndpoint;
    if (updates.birApiKey) updateData.birApiKey = updates.birApiKey;
    if (updates.birSandboxMode !== undefined) {
      updateData.birSandboxMode = updates.birSandboxMode.toString();
    }
    if (updates.settings) updateData.settings = updates.settings;

    await this.db
      .update(tenantSettings)
      .set(updateData)
      .where(eq(tenantSettings.tenantId, tenantId));

    return this.getTenantSettings(tenantId);
  }
}


