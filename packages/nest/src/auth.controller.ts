import { Controller, Get, Inject, Req, UseGuards } from '@nestjs/common'
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger'
import {
  ForbiddenError,
  requestedTenant,
  type ModernAdmin,
  type CurrentAdmin,
  type TenantMembership,
} from '@modern-admin/core'
import { MODERN_ADMIN } from './tokens.js'
import { AllowApiKey, ModernAdminAuthGuard, TenantEndpoint } from './auth.guard.js'

interface AdminRequest {
  currentAdmin?: CurrentAdmin
  headers?: Record<string, unknown>
}

/**
 * Exposes the current admin to the SPA. The guard runs first and either
 * stores the session principal on `req.currentAdmin` or throws 401 — the
 * frontend uses the 401 as its "show login screen" signal.
 *
 * Login events are recorded server-side by Better Auth's
 * `session.create.after` hook (wired in `apps/_shared/src/auth/build-better-auth.ts`),
 * which covers email/password, OAuth, passkey and api-key flows uniformly.
 */
@ApiTags('Admin / Auth')
@Controller('admin/api/auth')
export class AuthController {
  constructor(@Inject(MODERN_ADMIN) private readonly admin: ModernAdmin) {}

  @ApiCookieAuth('session')
  @ApiOperation({ summary: 'Resolve the current authenticated admin' })
  @Get('me')
  @UseGuards(ModernAdminAuthGuard)
  @TenantEndpoint('discovery')
  @AllowApiKey()
  async me(
    @Req() req: AdminRequest,
  ): Promise<{ user: CurrentAdmin; organizations?: TenantMembership[]; organizationId?: string }> {
    // Guard guarantees presence; the bang is just to satisfy the type.
    // The role's permission matrix is deliberately *not* returned: the SPA
    // decides what to render from `/admin/api/config`, whose action
    // descriptors are already pruned per principal by `toJSON(currentAdmin)`.
    // Shipping the raw matrix as well invited a second, divergent copy of the
    // same verdict — and handed an authenticated caller the whole map of what
    // it may not do, for no UI gain.
    const user = req.currentAdmin!
    const tenancy = this.admin.options.tenancy
    if (!tenancy || user.apiKey != null) return { user }
    const organizations = (await tenancy.list?.(user)) ?? []
    const selected = requestedTenant(req.headers)
    // The parallel config request has exactly the same header. Only report an
    // automatic selection when the resolver can also make it without a header.
    if (
      !tenancy.list ||
      (selected === undefined
        ? organizations.length === 1
        : organizations.some(({ id }) => id === selected))
    ) {
      try {
        const principal = await this.admin.resolveTenantPrincipal(user, selected)
        const organizationId = this.admin.tenantContext(principal)?.tenantId
        if (
          principal &&
          organizationId &&
          (!tenancy.list || organizations.some(({ id }) => id === organizationId))
        )
          return { user: principal, organizations, organizationId }
      } catch (error) {
        if (!(error instanceof ForbiddenError)) throw error
      }
    }
    return { user, organizations }
  }

  @ApiOperation({ summary: 'Public auth UI metadata (login providers etc.)' })
  @Get('ui-props')
  uiProps(): Record<string, unknown> {
    return this.admin.auth.getUiProps()
  }
}
