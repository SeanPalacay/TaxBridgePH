import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from "@nestjs/common";

@Injectable()
export class AdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const user = request.user;

    if (!user) {
      throw new ForbiddenException("Authentication required");
    }

    // Check if user has admin or tenant_admin role
    const allowedRoles = ["admin", "tenant_admin"];
    if (!allowedRoles.includes(user.role)) {
      throw new ForbiddenException("Admin access required");
    }

    return true;
  }
}



