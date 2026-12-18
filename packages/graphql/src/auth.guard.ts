import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common'
import { ForbiddenError, MODERN_ADMIN, requestedTenant, type ModernAdmin } from '@modern-admin/core'

interface AdminRequest {
  headers?: Record<string, unknown>
  currentAdmin?: unknown
  [key: string]: unknown
}

/** GraphQL-owned HTTP guard backed by core's transport-neutral auth port. */
@Injectable()
export class ModernAdminGraphqlAuthGuard implements CanActivate {
  constructor(@Inject(MODERN_ADMIN) private readonly admin: ModernAdmin) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AdminRequest>()
    const currentAdmin = await this.admin.auth.getCurrentUser(request)
    if (!currentAdmin) throw new UnauthorizedException()
    if (!this.admin.options.tenancy) {
      request.currentAdmin = currentAdmin
      return true
    }
    try {
      request.currentAdmin = await this.admin.resolveTenantPrincipal(
        currentAdmin,
        requestedTenant(request.headers),
      )
    } catch (error) {
      if (error instanceof ForbiddenError) throw new ForbiddenException()
      throw error
    }
    return true
  }
}
