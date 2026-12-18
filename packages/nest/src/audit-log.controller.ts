import {
  BadRequestException,
  Controller,
  ForbiddenException,
  Get,
  Inject,
  NotImplementedException,
  Optional,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common'
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger'
import type { ActionLogEntry, CurrentAdmin, ModernAdmin } from '@modern-admin/core'
import { z } from 'zod'
import { ModernAdminAuthGuard, TenantEndpoint } from './auth.guard.js'
import type { ModernAdminModuleOptions } from './module.js'
import { MODERN_ADMIN, MODERN_ADMIN_OPTIONS } from './tokens.js'

interface AdminRequest {
  currentAdmin?: CurrentAdmin
}

const queryZ = z
  .object({
    resourceId: z.string().min(1).optional(),
    recordId: z.string().min(1).optional(),
    userId: z.string().min(1).optional(),
    actions: z.string().min(1).optional(),
    from: z.iso.datetime().optional(),
    to: z.iso.datetime().optional(),
    limit: z.coerce.number().int().min(1).max(200).optional(),
    offset: z.coerce.number().int().min(0).optional(),
    before: z.coerce.number().int().min(0).optional(),
    beforeId: z.string().min(1).max(128).optional(),
  })
  .refine((query) => query.beforeId === undefined || query.before !== undefined, {
    message: '`beforeId` requires `before`',
    path: ['beforeId'],
  })

export interface AuditLogResponse {
  events: ActionLogEntry[]
}

@ApiTags('Admin / Audit Log')
@ApiCookieAuth('session')
@Controller('admin/api/audit-log')
@UseGuards(ModernAdminAuthGuard)
@TenantEndpoint()
export class AuditLogController {
  constructor(
    @Optional()
    @Inject(MODERN_ADMIN_OPTIONS)
    private readonly options?: ModernAdminModuleOptions,
    @Optional() @Inject(MODERN_ADMIN) private readonly admin?: ModernAdmin,
  ) {}

  @Get()
  async list(
    @Query() rawQuery: Record<string, unknown>,
    @Req() req: AdminRequest,
  ): Promise<AuditLogResponse> {
    this.assertAllowed(req.currentAdmin)
    const store = this.options?.logStore
    if (!store?.list) throw new NotImplementedException('Queryable log store is not configured')
    const parsed = queryZ.safeParse(rawQuery)
    if (!parsed.success) throw new BadRequestException(parsed.error.message)
    const query = parsed.data
    const tenantId = this.admin?.tenantContext(req.currentAdmin)?.tenantId
    if (this.admin?.options.tenancy && !tenantId) throw new ForbiddenException()
    const events = await store.list({
      ...(tenantId ? { tenantId } : {}),
      ...(query.resourceId ? { resourceId: query.resourceId } : {}),
      ...(query.recordId ? { recordId: query.recordId } : {}),
      ...(query.userId ? { userId: query.userId } : {}),
      ...(query.actions
        ? {
            actions: query.actions
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean),
          }
        : {}),
      ...(query.from ? { from: new Date(query.from) } : {}),
      ...(query.to ? { to: new Date(query.to) } : {}),
      ...(query.before != null ? { before: query.before } : {}),
      ...(query.beforeId != null ? { beforeId: query.beforeId } : {}),
      limit: query.limit ?? 50,
      offset: query.offset ?? 0,
    })
    if (!tenantId) return { events }
    const scoped = events.filter((event) => event.tenantId === tenantId)
    const resources = [...new Set(scoped.map((event) => event.resourceId))]
    const visible = new Set(
      await Promise.all(
        resources.map(async (id) =>
          (await this.admin!.canAccess(id, 'list', req.currentAdmin)) ? id : null,
        ),
      ),
    )
    return {
      events: scoped
        .filter((event) => visible.has(event.resourceId))
        .map((event) => {
          const {
            payload: _payload,
            result: _result,
            recordTitle: _recordTitle,
            ...summary
          } = event
          return summary
        }),
    }
  }

  private assertAllowed(admin: CurrentAdmin | undefined): void {
    const allowed = this.options?.auditLogRoles ?? ['admin']
    const role = admin?.role
    if (role === undefined || !allowed.includes(String(role))) {
      throw new ForbiddenException('Audit log is not available')
    }
  }
}
