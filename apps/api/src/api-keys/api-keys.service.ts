import { Injectable, Inject, NotFoundException, BadRequestException } from "@nestjs/common";
import { randomBytes, createHash } from "crypto";
import { eq, and, isNull } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { apiKeys } from "@repo/db";
import * as schema from "@repo/db";

export interface ApiKeyResponse {
  id: string;
  name: string;
  keyPrefix: string;
  permissions: string[];
  isActive: boolean;
  lastUsedAt?: string;
  expiresAt?: string;
  rateLimit: string;
  createdAt: string;
}

export interface CreateApiKeyResponse extends ApiKeyResponse {
  key: string; // Only returned on creation
}

@Injectable()
export class ApiKeysService {
  constructor(@Inject("DB") private db: PostgresJsDatabase<typeof schema>) {}

  /**
   * Generate a new API key
   */
  async createApiKey(
    tenantId: string,
    userId: string,
    data: {
      name: string;
      permissions?: string[];
      expiresAt?: Date;
      rateLimit?: string;
    },
  ): Promise<CreateApiKeyResponse> {
    // Generate a random API key
    const rawKey = `txb_${randomBytes(32).toString("hex")}`;
    const keyHash = createHash("sha256").update(rawKey).digest("hex");
    const keyPrefix = rawKey.substring(0, 12); // "txb_" + 8 chars

    const [newKey] = await this.db
      .insert(apiKeys)
      .values({
        tenantId,
        name: data.name,
        keyHash,
        keyPrefix,
        permissions: data.permissions || ["read", "write"],
        expiresAt: data.expiresAt,
        rateLimit: data.rateLimit || "1000",
        createdBy: userId,
      })
      .returning();

    return {
      id: newKey.id,
      name: newKey.name,
      keyPrefix: newKey.keyPrefix,
      permissions: newKey.permissions as string[] || [],
      isActive: newKey.isActive === "true",
      expiresAt: newKey.expiresAt?.toISOString(),
      rateLimit: newKey.rateLimit || "1000",
      createdAt: newKey.createdAt.toISOString(),
      key: rawKey, // Only returned on creation
    };
  }

  /**
   * Get all API keys for a tenant
   */
  async getApiKeys(tenantId: string): Promise<ApiKeyResponse[]> {
    const keys = await this.db
      .select()
      .from(apiKeys)
      .where(
        and(
          eq(apiKeys.tenantId, tenantId),
          isNull(apiKeys.revokedAt), // Exclude revoked keys
        ),
      )
      .orderBy(apiKeys.createdAt);

    return keys.map((key) => ({
      id: key.id,
      name: key.name,
      keyPrefix: key.keyPrefix,
      permissions: key.permissions as string[] || [],
      isActive: key.isActive === "true",
      lastUsedAt: key.lastUsedAt?.toISOString(),
      expiresAt: key.expiresAt?.toISOString(),
      rateLimit: key.rateLimit || "1000",
      createdAt: key.createdAt.toISOString(),
    }));
  }

  /**
   * Revoke an API key
   */
  async revokeApiKey(keyId: string, tenantId: string): Promise<void> {
    const [key] = await this.db
      .select()
      .from(apiKeys)
      .where(
        and(eq(apiKeys.id, keyId), eq(apiKeys.tenantId, tenantId)),
      );

    if (!key) {
      throw new NotFoundException(`API key ${keyId} not found`);
    }

    if (key.revokedAt) {
      throw new BadRequestException("API key is already revoked");
    }

    await this.db
      .update(apiKeys)
      .set({
        isActive: "false",
        revokedAt: new Date(),
      })
      .where(eq(apiKeys.id, keyId));
  }

  /**
   * Validate an API key
   * Returns tenantId if valid, throws error if invalid
   */
  async validateApiKey(rawKey: string): Promise<{ tenantId: string; permissions: string[] }> {
    const keyHash = createHash("sha256").update(rawKey).digest("hex");

    const [key] = await this.db
      .select()
      .from(apiKeys)
      .where(eq(apiKeys.keyHash, keyHash));

    if (!key) {
      throw new BadRequestException("Invalid API key");
    }

    if (key.isActive !== "true") {
      throw new BadRequestException("API key is inactive");
    }

    if (key.revokedAt) {
      throw new BadRequestException("API key has been revoked");
    }

    if (key.expiresAt && key.expiresAt < new Date()) {
      throw new BadRequestException("API key has expired");
    }

    // Update last used timestamp
    await this.db
      .update(apiKeys)
      .set({ lastUsedAt: new Date() })
      .where(eq(apiKeys.id, key.id));

    return {
      tenantId: key.tenantId,
      permissions: key.permissions as string[] || [],
    };
  }

  /**
   * Update API key settings
   */
  async updateApiKey(
    keyId: string,
    tenantId: string,
    updates: {
      name?: string;
      permissions?: string[];
      rateLimit?: string;
    },
  ): Promise<ApiKeyResponse> {
    const [key] = await this.db
      .select()
      .from(apiKeys)
      .where(
        and(eq(apiKeys.id, keyId), eq(apiKeys.tenantId, tenantId)),
      );

    if (!key) {
      throw new NotFoundException(`API key ${keyId} not found`);
    }

    await this.db
      .update(apiKeys)
      .set({
        ...(updates.name && { name: updates.name }),
        ...(updates.permissions && { permissions: updates.permissions }),
        ...(updates.rateLimit && { rateLimit: updates.rateLimit }),
      })
      .where(eq(apiKeys.id, keyId));

    const [updated] = await this.db
      .select()
      .from(apiKeys)
      .where(eq(apiKeys.id, keyId));

    return {
      id: updated.id,
      name: updated.name,
      keyPrefix: updated.keyPrefix,
      permissions: updated.permissions as string[] || [],
      isActive: updated.isActive === "true",
      lastUsedAt: updated.lastUsedAt?.toISOString(),
      expiresAt: updated.expiresAt?.toISOString(),
      rateLimit: updated.rateLimit || "1000",
      createdAt: updated.createdAt.toISOString(),
    };
  }
}

