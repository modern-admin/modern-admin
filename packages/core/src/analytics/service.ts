import type { ModernAdmin } from '../modern-admin.js'
import type { BaseResource, ParamsType, TimeSeriesQuery, TimeSeriesResult } from '../adapters'
import { previousTimeSeriesWindow } from '../adapters/time-series.js'
import { Filter, filterMapZ } from '../filter/filter.js'
import { ForbiddenError } from '../errors'
import { stableStringify } from '../diff'
import type { CurrentAdmin } from '../ports'
import type { ChartDef } from '../dashboard/store.js'
import {
  DAY,
  HOUR,
  MemoryAnalyticsRollupStore,
  rollupOptionsZ,
  type AnalyticsScope,
  type IAnalyticsRollupStore,
  type RollupDefinition,
  type RollupInvalidation,
  type RollupOptions,
} from './rollup.js'
import { definitions, matchDefinition, mergeable } from './definitions.js'
import { RollupInvalidatedError, readWindow, type ReadPlan, type ReadStats } from './reader.js'
import { RollupAccumulator } from './aggregate.js'

export interface AnalyticsRange {
  from: string | Date
  to: string | Date
}
function bounds(range: AnalyticsRange) {
  const from = new Date(range.from)
  const dateOnly = typeof range.to === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(range.to)
  const until = new Date(+new Date(range.to) + (dateOnly ? DAY : 1))
  if (!(+from < +until)) throw new RangeError('Invalid analytics interval')
  return { from, until }
}
async function hash(data: unknown) {
  const bytes = new TextEncoder().encode(stableStringify(data))
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, '0')).join('')
}
function options(resource: BaseResource): RollupOptions | undefined {
  const value = resource.decorate().options.analytics?.rollups
  if (!value) return
  return value === true ? {} : rollupOptionsZ.parse(value)
}

export function resolveAnalyticsScope(
  resource: BaseResource,
  admin?: CurrentAdmin,
): AnalyticsScope {
  const fn = resource.decorate().options.analytics?.scope
  if (!fn) return { key: 'global', filters: {} }
  const scope = fn(admin)
  if (!scope?.key || typeof scope.key !== 'string') throw new ForbiddenError()
  const filters = filterMapZ.parse(scope.filters)
  // Scope predicates are supplied by the host. Require exact scalar membership
  // so a string tenant id never becomes a substring search.
  for (const [path, value] of Object.entries(filters)) {
    const property = resource.property(path)
    if (
      !property?.isStored() ||
      property.isArray() ||
      path.includes('.') ||
      path.includes('~~') ||
      !value ||
      typeof value !== 'object' ||
      !('operator' in value) ||
      value.operator !== 'in' ||
      !value.values.length
    )
      throw new ForbiddenError()
  }
  return { key: scope.key, filters }
}

export class AnalyticsService {
  private charts: ChartDef[] = []
  private tenantCharts?: (principal: CurrentAdmin) => Promise<ChartDef[]>
  private readonly pending = new Map<string, Promise<TimeSeriesResult | undefined>>()
  private readonly quarantine = new Set<string>()
  private readonly store: IAnalyticsRollupStore
  private readonly reconciled = new Map<string, string>()
  constructor(private readonly admin: ModernAdmin) {
    this.store = admin.options.analyticsRollupStore ?? new MemoryAnalyticsRollupStore()
  }
  get enabled() {
    return this.admin.resources.some(
      (r) =>
        (!this.admin.options.tenancy || r.decorate().options.tenancy?.mode !== 'platform') &&
        !!options(r),
    )
  }
  setCharts(charts: ChartDef[]) {
    this.charts = charts
  }

  setTenantChartResolver(resolve: (principal: CurrentAdmin) => Promise<ChartDef[]>) {
    this.tenantCharts = resolve
  }

  private chartDefinitions(
    resource: BaseResource,
    opt: RollupOptions,
    now: number,
    principal?: CurrentAdmin,
  ) {
    if (!this.admin.options.tenancy) return definitions(resource, opt, this.charts, now)
    return this.tenantDefinitions(resource, opt, now, principal)
  }

  private async tenantDefinitions(
    resource: BaseResource,
    opt: RollupOptions,
    now: number,
    principal?: CurrentAdmin,
  ) {
    const charts = principal ? await this.tenantCharts?.(principal) : undefined
    return definitions(resource, opt, charts ?? [], now)
  }

  private async plan(
    resource: BaseResource,
    opt: RollupOptions,
    scope: AnalyticsScope,
    def: RollupDefinition,
    now: number,
    version: string,
  ): Promise<ReadPlan> {
    const { dateField, dimensions, field, filters } = def
    const definition = { dateField, dimensions, field, filters: { ...filters, ...scope.filters } }
    const identity = {
      resource: resource.decorate().id,
      scopeHash: await hash(
        resource.tenantContext
          ? [
              this.admin.options.tenancy?.namespace ?? this.admin.rootPath,
              resource.tenantContext,
              scope,
            ]
          : scope,
      ),
      definitionHash: await hash([1, resource.databaseName(), opt.version, definition]),
    }
    return {
      resource,
      definition,
      identity,
      version,
      store: this.store,
      grains: opt.granularity ?? ['day', 'hour'],
      maxGroups: opt.maxGroups ?? 500,
      now,
      retainFrom: Math.floor(now / DAY) * DAY - (opt.retentionDays ?? 3650) * DAY,
    }
  }

  /** Called after the transport has checked resource and property permissions. */
  async query(
    resource: BaseResource,
    filter: Filter,
    query: TimeSeriesQuery,
    currentAdmin?: CurrentAdmin,
  ): Promise<TimeSeriesResult> {
    if (this.admin.options.tenancy) {
      currentAdmin = await this.admin.resolveTenantPrincipal(currentAdmin)
      resource = this.admin.resourceForPrincipal(resource.decorate().id, currentAdmin)
    }
    const opt = options(resource)
    const scope = resolveAnalyticsScope(resource, currentAdmin)
    const scoped = Object.keys(scope.filters).length
      ? new Filter({ ...filter.toJSON(), ...scope.filters }, resource)
      : filter
    const direct = () =>
      this.admin.options.tenancy && Object.keys(scope.filters).length
        ? resource.aggregateTimeSeries(filter, query, new Filter(scope.filters, resource))
        : resource.aggregateTimeSeries(scoped, query)
    const id = resource.decorate().id
    const now = Date.now()
    const span = +query.to - +query.from
    if (
      !opt ||
      !resource.aggregateRollup ||
      !mergeable(query) ||
      !(span >= 0 && span <= 36500 * DAY) ||
      this.quarantine.has(id)
    )
      return direct()
    const date = resource.property(query.dateField)
    if (!date?.isStored() || date.isArray() || !['date', 'datetime'].includes(date.type()))
      return direct()
    if (Object.keys(scope.filters).some((path) => filter.get(path))) return direct()
    const candidates = await this.chartDefinitions(resource, opt, now, currentAdmin)
    // Plain totals are bounded by the schema and useful before a dashboard is saved.
    const group = query.groupBy ? resource.property(query.groupBy) : undefined
    const bounded =
      !query.groupBy ||
      (group?.isStored() && !group.isArray() && ['enum', 'boolean'].includes(group.type()))
    if (opt.mode !== 'manual' && query.metric === 'count' && bounded && !filter.isVisible()) {
      candidates.push({
        dateField: query.dateField,
        dimensions: query.groupBy ? [query.groupBy] : [],
        filters: {},
        start: +query.from,
        end: +query.to,
      })
    }
    for (const def of candidates) {
      const matches = matchDefinition(resource, def, query, filter)
      if (!matches) continue
      try {
        const version = await this.store.version(id)
        const plan = await this.plan(resource, opt, scope, def, now, version)
        const key = stableStringify([plan.identity, version, query, filter.toJSON()])
        const existing = this.pending.get(key)
        if (existing) return (await existing) ?? direct()
        const compute = async () => {
          const stats: ReadStats = { cached: 0, computed: 0 }
          const read = async (q: TimeSeriesQuery) => {
            const accumulator = new RollupAccumulator(q, def.dimensions, matches, plan.maxGroups)
            const complete = await readWindow(
              plan,
              +q.from,
              +q.to + 1,
              q.step === 'hour',
              stats,
              (start, rows) => accumulator.add(start, rows),
            )
            if (complete) return accumulator.finish()
          }
          const series = await read(query)
          if (!series) return
          const previous = query.comparePrevious
            ? await read(previousTimeSeriesWindow(query))
            : undefined
          if (query.comparePrevious && !previous) return
          if ((await this.store.version(id)) !== version) return
          return { series, previous, rollup: stats }
        }
        const work = compute()
        this.pending.set(key, work)
        try {
          return (await work) ?? direct()
        } finally {
          this.pending.delete(key)
        }
      } catch (error) {
        if (!(error instanceof RollupInvalidatedError))
          this.admin.logger.warn('Rollup read failed, using source aggregation', {
            resource: id,
            error,
          })
        return direct()
      }
    }
    return direct()
  }

  async invalidate(resource: string, range?: AnalyticsRange) {
    await this.drop(resource, range ? [bounds(range)] : undefined)
  }
  private async drop(resource: string, intervals?: RollupInvalidation[]) {
    try {
      await this.store.invalidate(resource, this.quarantine.has(resource) ? undefined : intervals)
      this.quarantine.delete(resource)
    } catch (error) {
      this.quarantine.add(resource)
      throw error
    }
  }

  /** Called by CRUD after commit. External writers should await notifyChange
   * so a failed invalidation can be retried by their delivery mechanism. */
  async mutation(id: string, records?: ParamsType[]) {
    try {
      await this.notifyChange(id, records)
    } catch (error) {
      this.admin.logger.error('Rollup invalidation failed', { resource: id, error })
    }
  }

  /** Pass both images for an update. Omit snapshots for an unknown batch. */
  async notifyChange(id: string, records?: ParamsType[]) {
    const resource = this.admin.resources.find((r) => r.decorate().id === id)
    if (!resource || !options(resource)) return
    const intervals: RollupInvalidation[] = []
    let complete = !!records?.length && records.length <= 100
    if (complete) {
      for (const field of resource.properties()) {
        if (!['date', 'datetime'].includes(field.type())) continue
        for (const record of records!) {
          const value = record[field.path()]
          if (value === null) continue
          const time = +new Date(value as string)
          if (!Number.isFinite(time)) {
            complete = false
            break
          }
          // Currently open hours cannot have published summaries. Avoid a
          // resource-wide version change on every append to a busy stream.
          if (time >= Math.floor(Date.now() / HOUR) * HOUR) continue
          intervals.push({
            dateField: field.path(),
            from: new Date(time),
            until: new Date(time + 1),
          })
        }
      }
    }
    if (complete && !intervals.length && !this.quarantine.has(id)) return
    await this.drop(id, complete ? intervals : undefined)
  }

  async rebuild(id: string, range: AnalyticsRange, currentAdmin?: CurrentAdmin) {
    const resource = this.admin.findResource(id)
    const interval = bounds(range)
    const grain = options(resource)?.granularity ?? ['day', 'hour']
    const size = grain.includes('day') ? DAY : HOUR
    await this.invalidate(id, range)
    return this.warm(resource, currentAdmin, {
      from: new Date(Math.floor(+interval.from / size) * size),
      until: new Date(Math.ceil(+interval.until / size) * size),
    })
  }

  private async warm(
    resource: BaseResource,
    currentAdmin?: CurrentAdmin,
    interval?: { from: Date; until: Date },
  ) {
    if (this.admin.options.tenancy) {
      currentAdmin = await this.admin.resolveTenantPrincipal(currentAdmin)
      resource = this.admin.resourceForPrincipal(resource.decorate().id, currentAdmin)
    }
    const opt = options(resource)
    const stats: ReadStats = { cached: 0, computed: 0 }
    if (!opt || !resource.aggregateRollup) return stats
    const scope = resolveAnalyticsScope(resource, currentAdmin)
    const now = Date.now()
    const id = resource.decorate().id
    if (this.quarantine.has(id)) await this.drop(id)
    const version = await this.store.version(id)
    const plans = await this.chartDefinitions(resource, opt, now, currentAdmin)
    if (interval && opt.mode !== 'manual') {
      for (const field of resource.properties()) {
        if (!field.isStored() || !['date', 'datetime'].includes(field.type())) continue
        if (!plans.some((p) => p.dateField === field.path() && !Object.keys(p.filters).length))
          plans.push({
            dateField: field.path(),
            dimensions: [],
            filters: {},
            start: +interval.from,
            end: +interval.until,
          })
      }
    }
    for (const def of plans) {
      const plan = await this.plan(resource, opt, scope, def, now, version)
      const start = Math.max(plan.retainFrom, interval ? +interval.from : def.start)
      const size = plan.grains.includes('hour') ? HOUR : DAY
      const end = Math.min(interval ? +interval.until : def.end, Math.floor(now / size) * size)
      if (end <= start) continue
      if (def.hourly && plan.grains.includes('hour'))
        await readWindow(plan, start, end, true, stats)
      if (!def.hourly || plan.grains.includes('day'))
        await readWindow(plan, start, end, false, stats)
    }
    return stats
  }

  /** Run from a scheduler or immediately after a saved dashboard changes. */
  async refresh({ maintenance = false }: { maintenance?: boolean } = {}) {
    const now = Date.now()
    const errors: unknown[] = []
    for (const resource of this.admin.resources) {
      try {
        const opt = options(resource)
        if (!opt) continue
        if (this.admin.options.tenancy && resource.decorate().options.tenancy?.mode === 'platform')
          continue
        const id = resource.decorate().id
        const today = new Intl.DateTimeFormat('en-CA', { timeZone: opt.timezone ?? 'UTC' }).format(
          now,
        )
        if (maintenance && this.reconciled.get(id) !== today) {
          const midnight = Math.floor(now / DAY) * DAY
          const days = opt.refresh?.reprocessLastDays ?? 3
          const retention = opt.retentionDays ?? 3650
          if (days)
            await this.drop(id, [
              { from: new Date(midnight - days * DAY), until: new Date(midnight) },
            ])
          await this.store.prune(
            id,
            new Date(midnight - retention * DAY),
            new Date(now - (opt.refresh?.reconcileDays ?? 30) * DAY),
          )
          this.reconciled.set(id, today)
        }
        if (this.admin.options.tenancy) {
          for (const {
            principal,
            tenantId,
          } of (await this.admin.options.analyticsTenantPrincipals?.(id)) ?? []) {
            try {
              const verified = await this.admin.resolveTenantPrincipal(principal, tenantId)
              if (await this.admin.canAccess(id, 'list', verified))
                await this.warm(resource, verified)
            } catch (error) {
              if (!(error instanceof ForbiddenError)) throw error
            }
          }
        } else if (resource.decorate().options.analytics?.scope) {
          for (const principal of (await this.admin.options.analyticsPrincipals?.(id)) ?? [])
            await this.warm(resource, principal)
        } else await this.warm(resource)
      } catch (error) {
        if (!(error instanceof RollupInvalidatedError)) errors.push(error)
      }
    }
    if (errors.length) throw new AggregateError(errors, 'Analytics refresh failed')
  }
}
