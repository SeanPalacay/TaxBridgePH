import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { ROLES_KEY, UserRole } from "../decorators/roles.decorator";
import { users } from "@repo/db";
import { eq } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as schema from "@repo/db";

/**
 * RolesGuard - RBAC enforcement for NestJS endpoints
 * 
 * Per TOR Section 2.4: "Role-Based Access Control (RBAC): Admin, Manager, 
 * Accountant roles enforced via NestJS Guards"
 * 
 * Usage:
 * 1. Apply @Roles() decorator with required roles
 * 2. Apply @UseGuards(JwtAuthGuard, RolesGuard) to endpoint
 * 
 * Role Hierarchy (TOR Section 6.1):
 * - admin: Full access to all features
 * - manager: Read invoices, approve uploads, view audit logs
 * - accountant: Create/edit invoices, upload CSV, retry transmissions
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    private reflector: Reflector,
    @Inject("DB") private db: PostgresJsDatabase<typeof schema>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    // Get required roles from decorator
    const requiredRoles = this.reflector.getAllAndOverride<UserRole[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    // If no roles required, allow access
    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const user = request.user;

    if (!user || !user.userId) {
      throw new ForbiddenException("User not authenticated");
    }

    // Fetch user from database to get current role
    const dbUserResult = await this.db.query.users.findFirst({
      where: eq(users.id, user.userId),
    });

    if (!dbUserResult) {
      throw new ForbiddenException("User not found in database");
    }

    // Type assertion to ensure all fields are available
    const dbUser = dbUserResult as typeof users.$inferSelect;

    // Check if user is active
    if (dbUser.isActive === "false") {
      throw new ForbiddenException("User account is deactivated");
    }

    // Attach tenant info to request for downstream use
    request.user = {
      ...user,
      role: dbUser.role,
      tenantId: dbUser.tenantId,
    };

    // Check if user has required role
    const hasRole = requiredRoles.includes(dbUser.role as UserRole);

    if (!hasRole) {
      throw new ForbiddenException(
        `Access denied. Required roles: ${requiredRoles.join(", ")}. Your role: ${dbUser.role}`
      );
    }

    return true;
  }
}

/**
 * Permission definitions for each role
 * Used for programmatic permission checks
 */
export const ROLE_PERMISSIONS: Record<UserRole, string[]> = {
  admin: [
    // All permissions
    "invoices:read",
    "invoices:create",
    "invoices:update",
    "invoices:delete",
    "invoices:transmit",
    "invoices:retry",
    "bulk:upload",
    "bulk:approve",
    "keys:read",
    "keys:upload",
    "keys:rotate",
    "keys:revoke",
    "audit:read",
    "audit:export",
    "settings:read",
    "settings:update",
    "users:read",
    "users:invite",
    "users:update",
    "users:delete",
    "tenant:read",
    "tenant:update",
  ],
  manager: [
    // Manager permissions
    "invoices:read",
    "invoices:transmit",
    "bulk:approve",
    "audit:read",
    "audit:export",
    "settings:read",
    "users:read",
  ],
  accountant: [
    // Accountant permissions
    "invoices:read",
    "invoices:create",
    "invoices:update",
    "invoices:retry",
    "bulk:upload",
    "keys:read",
    "settings:read",
  ],
};

/**
 * Check if a role has a specific permission
 */
export function hasPermission(role: UserRole, permission: string): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

