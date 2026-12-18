import {
  Body,
  BadRequestException,
  Controller,
  ForbiddenException,
  Inject,
  Optional,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common'
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger'
import {
  aggregationOpZ,
  aggregationStepZ,
  subdayMillis,
  ForbiddenError,
  Filter,
  filterMapZ,
  type ModernAdmin,
  NotImplementedError,
} from '@modern-admin/core'
import type { CurrentAdmin, TimeSeriesQuery, TimeSeriesResult } from '@modern-admin/core'
import { z } from 'zod'
import { MODERN_ADMIN, MODERN_ADMIN_OPTIONS } from './tokens.js'
import { ModernAdminAuthGuard, TenantEndpoint } from './auth.guard.js'
import type { ModernAdminModuleOptions } from './module.js'
import { requestLocale, translateServerMessage } from './server-i18n.js'

const requestZ = z
  .object({
    resource: z.string().min(1),
    dateField: z.string().min(1),
    step: aggregationStepZ,
    metric: aggregationOpZ,
    field: z.string().min(1).optional(),
    groupBy: z.string().min(1).optional(),
    topN: z.number().int().min(1).max(50).optional(),
    from: z.iso.datetime(),
    to: z.iso.datetime(),
    filters: filterMapZ.optional(),
    comparePrevious: z.boolean().optional(),
    /** Resource id whose records the groupBy series keys (FK ids) belong to. */
    groupByLabelResource: z.string().min(1).optional(),
  })
  .refine(
    (q) => {
      const ms = subdayMillis(q.step)
      const span = Date.parse(q.to) - Date.parse(q.from)
      return span >= 0 && (!ms || span < 5000 * ms)
    },
    { path: ['to'] },
  )

export type TimeSeriesRequest = z.infer<typeof requestZ>

export interface TimeSeriesResponse extends TimeSeriesResult {
  /**
   * Whether time-series queries are supported on this resource. When `false`,
   * the UI displays the "your DB doesn't support charts" message and `series`
   * is empty.
   */
  supported: boolean
  /**
   * Populated when `groupByLabelResource` was requested — maps each FK series
   * key (the raw id) to the referenced record's title string.
   */
  resolvedLabels?: Record<string, string>
  /** The normal list cannot reproduce this aggregation's row scope. */
  drilldownSupported?: false
}

interface AdminRequest {
  currentAdmin?: CurrentAdmin
  headers?: Record<string, string | string[] | undefined>
}

/**
 * POST /admin/api/timeseries
 *
 * Single endpoint powering every chart on the dashboard. KPI mode is just
 * `step: 'all'`. Multi-series breakdown via `groupBy`, top-N truncation
 * happens adapter-side.
 *
 * The raw SQL string captured by the adapter is forwarded to the client only
 * when the caller's role is in `timeseriesSqlRoles` (default `['admin']`).
 *
 * Aggregates are record data, so the endpoint answers only what the caller
 * could read through the `list` action: the resource must pass
 * `canAccess(resource, 'list')` (role matrix, `isAccessible`, api-key
 * allowlist) and every aggregated property — `dateField`, `field`,
 * `groupBy` — must be accessible to the caller, otherwise 403. FK labels
 * (`groupByLabelResource`) are resolved only when that resource passes the
 * same `list` gate; otherwise the series keep their raw keys.
 */
@ApiTags('Admin / Analytics')
@ApiCookieAuth('session')
@Controller('admin/api')
@UseGuards(ModernAdminAuthGuard)
@TenantEndpoint()
export class AnalyticsController {
  constructor(
    @Inject(MODERN_ADMIN) private readonly admin: ModernAdmin,
    @Optional()
    @Inject(MODERN_ADMIN_OPTIONS)
    private readonly options?: ModernAdminModuleOptions,
  ) {}

  @ApiOperation({ summary: 'Aggregate time-series for a resource (KPI = step:"all")' })
  @Post('timeseries')
  async timeseries(@Body() body: unknown, @Req() req: AdminRequest): Promise<TimeSeriesResponse> {
    const resultBody = requestZ.safeParse(body)
    if (!resultBody.success) throw new BadRequestException()
    const parsed = resultBody.data

    let resource
    try {
      resource = this.admin.resourceForPrincipal(parsed.resource, req.currentAdmin)
    } catch {
      return { series: [], supported: false }
    }

    const currentAdmin = req.currentAdmin
    const locale = requestLocale(req.headers, this.options?.serverLocales)
    if (!(await this.admin.canAccess(parsed.resource, 'list', currentAdmin))) {
      throw new ForbiddenException(
        translateServerMessage(
          locale,
          'errors:resourceForbidden',
          { resource: parsed.resource },
          this.options?.serverLocales,
        ),
      )
    }
    if (parsed.metric !== 'count' && !parsed.field) throw new BadRequestException()
    const accessible = await this.admin.accessiblePropertyPaths(resource, currentAdmin)
    const filter = new Filter(parsed.filters ?? {}, resource)
    for (const path of [
      parsed.dateField,
      parsed.field,
      parsed.groupBy,
      ...Object.keys(filter.filters),
    ]) {
      if (path !== undefined && !isPathAccessible(path, accessible)) {
        throw new ForbiddenException(
          translateServerMessage(
            locale,
            'errors:propertyForbidden',
            { property: path, resource: parsed.resource },
            this.options?.serverLocales,
          ),
        )
      }
    }

    if (!resource.supportsTimeSeries()) {
      return { series: [], supported: false }
    }

    const query: TimeSeriesQuery = {
      dateField: parsed.dateField,
      step: parsed.step,
      metric: parsed.metric,
      ...(parsed.field ? { field: parsed.field } : {}),
      ...(parsed.groupBy ? { groupBy: parsed.groupBy } : {}),
      ...(parsed.topN !== undefined ? { topN: parsed.topN } : {}),
      from: new Date(parsed.from),
      to: new Date(parsed.to),
      ...(parsed.comparePrevious ? { comparePrevious: true } : {}),
    }

    let result: TimeSeriesResult
    try {
      result = await this.admin.analytics.query(resource, filter, query, currentAdmin)
    } catch (err) {
      if (err instanceof ForbiddenError)
        throw new ForbiddenException(
          translateServerMessage(
            locale,
            'errors:resourceForbidden',
            { resource: parsed.resource },
            this.options?.serverLocales,
          ),
        )
      if (err instanceof NotImplementedError) {
        return { series: [], supported: false }
      }
      throw err
    }

    // Resolve FK groupBy series keys to human-readable titles.
    let resolvedLabels: Record<string, string> | undefined
    if (
      parsed.groupByLabelResource &&
      (await this.admin.canAccess(parsed.groupByLabelResource, 'list', currentAdmin))
    ) {
      try {
        const refResource = this.admin.resourceForPrincipal(
          parsed.groupByLabelResource,
          currentAdmin,
        )
        const SPECIAL = new Set(['__total__', '__other__', '__null__'])
        const ids = [...new Set(result.series.map((s) => s.key).filter((k) => !SPECIAL.has(k)))]
        if (ids.length > 0) {
          const records = await refResource.findMany(ids)
          resolvedLabels = Object.fromEntries(records.map((r) => [r.id(), r.title()]))
        }
      } catch {
        // Silently skip — labels degrade to raw keys.
      }
    }

    // Strip SQL when caller's role is not allowed to inspect it.
    const sqlRoles = this.options?.timeseriesSqlRoles ?? ['admin']
    const role = currentAdmin?.role
    const canSeeSql =
      !this.admin.tenantContext(currentAdmin) && role !== undefined && sqlRoles.includes(role)
    const out: TimeSeriesResponse = {
      series: result.series,
      ...(result.previous ? { previous: result.previous } : {}),
      ...(canSeeSql && result.sql ? { sql: result.sql } : {}),
      ...(result.rollup ? { rollup: result.rollup } : {}),
      ...(result.truncated ? { truncated: true } : {}),
      ...(resolvedLabels ? { resolvedLabels } : {}),
      ...(resource.decorate().options.analytics?.scope ? { drilldownSupported: false } : {}),
      supported: true,
    }
    return out
  }
}

/** `path` itself, or a parent property of it (`meta` covers `meta.amount`), is accessible. */
const isPathAccessible = (path: string, accessible: Set<string>): boolean => {
  if (accessible.has(path)) return true
  for (let dot = path.lastIndexOf('.'); dot > 0; dot = path.lastIndexOf('.', dot - 1)) {
    if (accessible.has(path.slice(0, dot))) return true
  }
  return false
}
