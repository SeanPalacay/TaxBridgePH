import { createParamDecorator, ExecutionContext } from "@nestjs/common";

/**
 * User payload extracted from JWT token
 */
export interface CurrentUserPayload {
  userId: string;
  email: string;
  role: "admin" | "manager" | "accountant";
  tenantId?: string;
}

/**
 * CurrentUser decorator for extracting authenticated user from request
 * 
 * Per TOR Section 5.2: "Never access req.user directly. Use the custom @CurrentUser() decorator"
 * 
 * @example
 * @Get('profile')
 * @UseGuards(JwtAuthGuard)
 * async getProfile(@CurrentUser() user: CurrentUserPayload) {
 *   return { userId: user.userId, email: user.email };
 * }
 * 
 * @example
 * // Get specific property
 * @Get('tenant')
 * async getTenant(@CurrentUser('tenantId') tenantId: string) {
 *   return { tenantId };
 * }
 */
export const CurrentUser = createParamDecorator(
  (data: keyof CurrentUserPayload | undefined, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    const user = request.user as CurrentUserPayload;

    // If specific property requested, return just that property
    if (data) {
      return user?.[data];
    }

    // Return full user object
    return user;
  },
);

