import {
  BadRequestException,
  Body,
  ConflictException,
  Headers,
  Header,
  ServiceUnavailableException,
  Controller,
  ForbiddenException,
  Get,
  Inject,
  Optional,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common'
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger'
import {
  EMPTY_DASHBOARD,
  uuidv7,
  dashboardBlobZ,
  type CurrentAdmin,
  type DashboardBlob,
  type ModernAdmin,
} from '@modern-admin/core'
import {
  dashboardConfigKey,
  dashboardRevision,
  replaceDashboardConfig,
} from './ai-dashboard-review.js'
import { AnalyticsScheduler } from './analytics-scheduler.js'
import { MODERN_ADMIN, MODERN_ADMIN_OPTIONS } from './tokens.js'
import { ModernAdminAuthGuard, TenantEndpoint } from './auth.guard.js'
import { tenantConfigStore } from './tenant-config.js'
import type { ModernAdminModuleOptions } from './module.js'

interface AdminRequest {
  currentAdmin?: CurrentAdmin
}

@ApiTags('Admin / Dashboard')
@ApiCookieAuth('session')
@Controller('admin/api/dashboard')
@UseGuards(ModernAdminAuthGuard)
@TenantEndpoint()
export class DashboardController {
  constructor(
    @Optional()
    @Inject(MODERN_ADMIN_OPTIONS)
    private readonly options?: ModernAdminModuleOptions,
    @Optional() @Inject(AnalyticsScheduler) private readonly analytics?: AnalyticsScheduler,
    @Optional() @Inject(MODERN_ADMIN) private readonly admin?: ModernAdmin,
  ) {}

  @ApiOperation({
    summary: 'Load the shared dashboard layout (global, all admins see the same charts)',
  })
  @Get()
  @Header('Cache-Control', 'no-store')
  async load(
    @Req() req?: AdminRequest,
  ): Promise<{ dashboard: DashboardBlob; revision: string | null }> {
    const store = this.store(req?.currentAdmin)
    if (!store) return { dashboard: EMPTY_DASHBOARD, revision: null }
    const raw = await store.get('global', null, dashboardConfigKey)
    return {
      dashboard: raw == null ? EMPTY_DASHBOARD : dashboardBlobZ.parse(raw),
      revision: store.compareAndSet ? dashboardRevision(raw) : null,
    }
  }

  @ApiOperation({ summary: 'Save the shared dashboard layout' })
  @Put()
  async save(
    @Body() body: unknown,
    @Req() req: AdminRequest,
    @Headers('if-match') expected?: string,
  ): Promise<{ ok: true; revision: string }> {
    this.assertCanEdit(req.currentAdmin)
    const store = this.store(req.currentAdmin)
    if (!store?.compareAndSet) throw new ServiceUnavailableException()
    const parsed = dashboardBlobZ.safeParse(body)
    if (!parsed.success) throw new BadRequestException()
    const raw = await store.get('global', null, dashboardConfigKey)
    if (expected !== `"${dashboardRevision(raw)}"`) throw new ConflictException()
    const value = { ...parsed.data, _revision: uuidv7() }
    await replaceDashboardConfig(store, null, dashboardConfigKey, raw, value)
    if (!this.admin?.options.tenancy) this.analytics?.dashboardSaved(value.charts)
    return { ok: true, revision: dashboardRevision(value) }
  }

  private store(principal?: CurrentAdmin) {
    const store = this.options?.configStore
    return store && tenantConfigStore(store, this.admin, principal)
  }

  private assertCanEdit(admin: CurrentAdmin | undefined): void {
    const allowed = this.options?.dashboardRoles ?? ['admin']
    const role = admin?.role
    if (role === undefined || !allowed.includes(String(role))) {
      throw new ForbiddenException('You are not allowed to edit the dashboard')
    }
  }
}
