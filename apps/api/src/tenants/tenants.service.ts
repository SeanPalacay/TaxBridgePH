import { Injectable, Inject, NotFoundException } from "@nestjs/common";
import { invoices, tenants, users } from "@repo/db";
import { eq, sql, and, gte } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as schema from "@repo/db";

export interface TenantProfile {
  id: string;
  tin: string;
  registeredName: string;
  subscriptionTier: string;
  settings: Record<string, any>;
  contactEmail?: string;
  contactPhone?: string;
  address?: string;
  createdAt: string;
  stats: {
    totalInvoices: number;
    transmittedThisMonth: number;
    pendingCount: number;
    usersCount: number;
  };
}

@Injectable()
export class TenantsService {
  constructor(@Inject("DB") private db: PostgresJsDatabase<typeof schema>) {}

  /**
   * Get tenant profile with stats
   */
  async getTenantProfile(tenantId: string): Promise<TenantProfile> {
    // Get tenant
    const [tenant] = await this.db
      .select()
      .from(tenants)
      .where(eq(tenants.id, tenantId));

    if (!tenant) {
      throw new NotFoundException(`Tenant ${tenantId} not found`);
    }

    // Get stats
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const [totalInvoices] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(invoices)
      .where(eq(invoices.tenantId, tenantId));

    const [transmittedThisMonth] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(invoices)
      .where(
        and(
          eq(invoices.tenantId, tenantId),
          eq(invoices.birStatus, "ACCEPTED"),
          gte(invoices.createdAt, startOfMonth),
        ),
      );

    const [pendingCount] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(invoices)
      .where(
        and(
          eq(invoices.tenantId, tenantId),
          eq(invoices.birStatus, "PENDING"),
        ),
      );

    const [usersCount] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(users)
      .where(eq(users.tenantId, tenantId));

    return {
      id: tenant.id,
      tin: tenant.tin,
      registeredName: tenant.registeredName,
      subscriptionTier: tenant.subscriptionTier,
      settings: {},
      contactEmail: tenant.email || undefined,
      contactPhone: tenant.phone || undefined,
      address: tenant.address || undefined,
      createdAt: tenant.createdAt.toISOString(),
      stats: {
        totalInvoices: totalInvoices.count || 0,
        transmittedThisMonth: transmittedThisMonth.count || 0,
        pendingCount: pendingCount.count || 0,
        usersCount: usersCount.count || 0,
      },
    };
  }

  /**
   * Update tenant profile
   */
  async updateTenantProfile(
    tenantId: string,
    updates: {
      registeredName?: string;
      contactEmail?: string;
      contactPhone?: string;
      address?: string;
    },
  ): Promise<TenantProfile> {
    // Get current tenant
    const [tenant] = await this.db
      .select()
      .from(tenants)
      .where(eq(tenants.id, tenantId));

    if (!tenant) {
      throw new NotFoundException(`Tenant ${tenantId} not found`);
    }

    // Update tenant
    await this.db
      .update(tenants)
      .set({
        ...(updates.registeredName && { registeredName: updates.registeredName }),
        ...(updates.contactEmail !== undefined && { email: updates.contactEmail }),
        ...(updates.contactPhone !== undefined && { phone: updates.contactPhone }),
        ...(updates.address !== undefined && { address: updates.address }),
        updatedAt: new Date(),
      })
      .where(eq(tenants.id, tenantId));

    return this.getTenantProfile(tenantId);
  }

  /**
   * Get all tenants (super admin only)
   */
  async getAllTenants() {
    const allTenants = await this.db.select().from(tenants);
    return allTenants.map((t) => ({
      id: t.id,
      tin: t.tin,
      registeredName: t.registeredName,
      subscriptionTier: t.subscriptionTier,
      createdAt: t.createdAt.toISOString(),
    }));
  }
}

