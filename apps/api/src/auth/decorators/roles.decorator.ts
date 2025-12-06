import { SetMetadata } from "@nestjs/common";

/**
 * User Roles (TOR Section 6.1)
 * - admin: Full access, can manage keys, users, and tenant settings
 * - manager: Can view invoices, approve bulk uploads, access audit logs
 * - accountant: Can create/edit invoices, upload CSV, retry transmissions
 */
export type UserRole = "admin" | "manager" | "accountant";

export const ROLES_KEY = "roles";

/**
 * Roles decorator for specifying required roles on endpoints
 * 
 * @example
 * @Roles('admin')
 * @UseGuards(JwtAuthGuard, RolesGuard)
 * async deleteUser() { ... }
 * 
 * @example
 * @Roles('admin', 'manager')
 * @UseGuards(JwtAuthGuard, RolesGuard)
 * async viewAuditLogs() { ... }
 */
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);

