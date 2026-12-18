import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  Optional,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import {
  ForbiddenError,
  requestedTenant,
  type CurrentAdmin,
  type ModernAdmin,
} from '@modern-admin/core'
import { MODERN_ADMIN, MODERN_ADMIN_OPTIONS } from './tokens.js'
import type { ModernAdminModuleOptions } from './module.js'
import { requestLocale, translateServerMessage } from './server-i18n.js'

interface AdminRequest {
  headers?: Record<string, string | string[] | undefined>
  currentAdmin?: unknown
  [key: string]: unknown
}

const ALLOW_API_KEY = Symbol.for('@modern-admin/nest:AllowApiKey')
const TENANT_ENDPOINT = Symbol.for('@modern-admin/nest:TenantEndpoint')

/** Opt in after every store and resource used by the endpoint is tenant-aware. */
export const TenantEndpoint = (
  mode: 'scoped' | 'discovery' = 'scoped',
): ClassDecorator & MethodDecorator => SetMetadata(TENANT_ENDPOINT, mode)

/**
 * Opts a controller (or a single handler) guarded by
 * {@link ModernAdminAuthGuard} into accepting API-key principals.
 *
 * A key's permissions are a `resource × action` allowlist, and the only place
 * that reads it is the core gate `ModernAdmin.invoke()` / `canAccess()` run.
 * So mark an endpoint only when **everything** it returns or changes goes
 * through that gate — otherwise the key acts with its owner's full role there.
 */
export const AllowApiKey = (): ClassDecorator & MethodDecorator => SetMetadata(ALLOW_API_KEY, true)

const reflector = new Reflector()

/**
 * Resolves the current admin via the configured IAuthProvider and stores it
 * on the request as `req.currentAdmin`. Returns 401 when the provider yields
 * no user — except for the auth provider's own login endpoint, which is
 * mounted separately and not behind this guard.
 *
 * API-key principals get 403 unless the route is marked {@link AllowApiKey}.
 * An API key authenticates as its owner, and its permissions only narrow what
 * `invoke()` lets through; an endpoint that reads stores directly (audit log,
 * history, webhooks, dashboard, …) would otherwise serve the key with the
 * owner's full role. Default-deny keeps a newly added endpoint closed to keys
 * until someone decides it is gated.
 */
@Injectable()
export class ModernAdminAuthGuard implements CanActivate {
  constructor(
    @Inject(MODERN_ADMIN) private readonly admin: ModernAdmin,
    @Optional()
    @Inject(MODERN_ADMIN_OPTIONS)
    private readonly options?: ModernAdminModuleOptions,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AdminRequest>()
    const currentAdmin = await this.admin.auth.getCurrentUser(req)
    if (!currentAdmin) throw new UnauthorizedException()
    if (currentAdmin.apiKey != null && !allowsApiKey(context)) {
      throw new ForbiddenException({
        code: 'API_KEY_NOT_ALLOWED',
        message: translateServerMessage(
          requestLocale(req.headers, this.options?.serverLocales),
          'errors:apiKeyEndpointForbidden',
          undefined,
          this.options?.serverLocales,
        ),
      })
    }
    if (this.admin.options.tenancy) {
      const mode = reflector.getAllAndOverride<'scoped' | 'discovery'>(TENANT_ENDPOINT, [
        context.getHandler(),
        context.getClass(),
      ])
      if (!mode) throw new ForbiddenException()
      req.currentAdmin =
        mode === 'discovery' && currentAdmin.apiKey == null
          ? currentAdmin
          : await resolveTenant(this.admin, currentAdmin, req.headers)
    } else {
      req.currentAdmin = currentAdmin
    }
    return true
  }
}

const allowsApiKey = (context: ExecutionContext): boolean =>
  reflector.getAllAndOverride<boolean | undefined>(ALLOW_API_KEY, [
    context.getHandler(),
    context.getClass(),
  ]) === true

async function resolveTenant(
  admin: ModernAdmin,
  identity: CurrentAdmin,
  headers: AdminRequest['headers'],
): Promise<CurrentAdmin | undefined> {
  try {
    return await admin.resolveTenantPrincipal(identity, requestedTenant(headers))
  } catch (error) {
    if (error instanceof ForbiddenError) throw new ForbiddenException()
    throw error
  }
}

/**
 * Guard for `/admin/api/config`, the one endpoint that may legitimately be
 * answered without a session.
 *
 * It resolves the principal like `ModernAdminAuthGuard` does, but what it
 * does with an absent one depends on `ModernAdminModuleOptions.publicConfig`:
 *
 * - `false` (the default) — 401, same as every other admin endpoint. The SPA
 *   tolerates this: it fires the config query in parallel with the session
 *   check and re-runs it after login.
 * - `true` — the request proceeds anonymously. `ConfigController` then hands
 *   `null` to `admin.toJSON()`, which applies the same `isAccessible` /
 *   `isVisible` filtering as the authenticated path, with no principal. An
 *   anonymous caller therefore never sees more than a logged-in one.
 */
@Injectable()
export class ModernAdminConfigGuard implements CanActivate {
  constructor(
    @Inject(MODERN_ADMIN) private readonly admin: ModernAdmin,
    @Optional()
    @Inject(MODERN_ADMIN_OPTIONS)
    private readonly options?: ModernAdminModuleOptions,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AdminRequest>()
    const currentAdmin = await this.resolve(req)
    if (currentAdmin) {
      req.currentAdmin = this.admin.options.tenancy
        ? await resolveTenant(this.admin, currentAdmin, req.headers)
        : currentAdmin
      return true
    }
    if (this.options?.publicConfig && !this.admin.options.tenancy) return true
    throw new UnauthorizedException()
  }

  private async resolve(req: AdminRequest): Promise<CurrentAdmin | null> {
    try {
      return await this.admin.auth.getCurrentUser(req)
    } catch {
      return null
    }
  }
}
