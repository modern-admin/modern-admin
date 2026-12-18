import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  OnApplicationBootstrap,
  OnModuleDestroy,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common'
import { CronService } from '@modern-admin/queue'
import {
  alertRuleInputZ,
  dashboardBlobZ,
  Filter,
  filterMapZ,
  ForbiddenError,
  ResourceNotFoundError,
  resolveAnalyticsScope,
  stableStringify,
  uuidv7,
  type ActivityNotification,
  type AlertMetric,
  type AlertRule,
  type AlertRuleInput,
  type AnalyticsAlertsSnapshot,
  type ChartDef,
  type CurrentAdmin,
  type ModernAdmin,
} from '@modern-admin/core'
import { z } from 'zod'
import { dashboardConfigKey } from './ai-dashboard-review.js'
import type { ModernAdminModuleOptions } from './module.js'
import { MODERN_ADMIN, MODERN_ADMIN_OPTIONS } from './tokens.js'
import { tenantConfigStore } from './tenant-config.js'
import {
  assertTransferFilters,
  resolveTransferIdentity,
  transferDigest,
} from './transfer-access.js'
import { alertStateZ, alertStepMillis, evaluateAlertWindow } from './analytics-alert-state.js'

const PREFIX = 'analytics-alerts:v1:'
const MAX_RULES = 24
const MAX_EVENTS = 100
const ruleZ = alertRuleInputZ.extend({
  id: z.uuidv7(),
  state: alertStateZ,
  metricVersion: z.string(),
})
const eventZ = z.object({
  id: z.uuidv7(),
  chartId: z.uuid(),
  metricVersion: z.string(),
  at: z.number(),
  kind: z.enum(['breached', 'recovered']),
  value: z.number(),
  threshold: z.number(),
  step: alertRuleInputZ.shape.step,
})
const subscriptionZ = z.object({
  owner: z.string(),
  tenantId: z.string().optional(),
  rules: z.array(ruleZ),
  events: z.array(eventZ),
})
type Subscription = z.infer<typeof subscriptionZ>

export const analyticsAlertResolver = (options: ModernAdminModuleOptions) =>
  options.analyticsAlerts?.resolveCurrentAdmin ?? options.dataTransfer?.export?.resolveCurrentAdmin

export const analyticsAlertsEnabled = (options: ModernAdminModuleOptions) =>
  Boolean(options.configStore?.compareAndSet && analyticsAlertResolver(options))

@Injectable()
export class AnalyticsAlertsService implements OnApplicationBootstrap, OnModuleDestroy {
  private timer?: ReturnType<typeof setInterval>
  private running?: Promise<void>

  constructor(
    @Inject(MODERN_ADMIN) private readonly admin: ModernAdmin,
    @Inject(MODERN_ADMIN_OPTIONS) private readonly options: ModernAdminModuleOptions,
    @Optional() @Inject(CronService) private readonly cron?: CronService,
  ) {}

  get enabled() {
    return analyticsAlertsEnabled(this.options)
  }

  onApplicationBootstrap() {
    if (!this.enabled) return
    if (this.cron) {
      this.cron.register({
        name: this.scopeId,
        cron: '* * * * *',
        skipIfRunning: true,
        handler: () => this.check(),
      })
    } else {
      this.timer = setInterval(() => {
        void this.check().catch(() => this.admin.logger.error('Analytics alert polling failed'))
      }, 60_000)
      this.timer.unref()
    }
  }

  async onModuleDestroy() {
    clearInterval(this.timer)
    await this.running?.catch(() => undefined)
  }

  async list(principal: CurrentAdmin): Promise<AnalyticsAlertsSnapshot> {
    this.assertEnabled()
    const subscription = await this.load(principal)
    const charts = await this.charts(principal)
    return {
      metrics: [...charts.values()].map(({ chart }) => this.metric(chart)),
      rules: subscription.rules.map(({ state, metricVersion, ...rule }): AlertRule => {
        const metric = charts.get(rule.chartId)
        if (!metric || metric.version !== metricVersion || state.failed)
          return { ...rule, state: 'unavailable' }
        return {
          ...rule,
          state:
            state.value === undefined
              ? 'waiting'
              : state.value === null
                ? 'noData'
                : state.active
                  ? 'breached'
                  : state.streak > 0
                    ? 'confirming'
                    : 'normal',
          value: state.value ?? undefined,
          checkedAt: state.value === undefined ? undefined : state.lastWindow,
        }
      }),
    }
  }

  async save(principal: CurrentAdmin, input: AlertRuleInput, id?: string): Promise<{ id: string }> {
    this.assertEnabled()
    const { chartId } = input
    const metric = (await this.charts(principal)).get(chartId)
    if (!metric) throw new ForbiddenException()
    const ruleId = id ?? uuidv7()
    await this.change(principal, (subscription) => {
      const existing = subscription.rules.find((rule) => rule.id === ruleId)
      if (id && !existing) throw new NotFoundException()
      if (!id && subscription.rules.length >= MAX_RULES) throw new ConflictException()
      const reset =
        !existing ||
        existing.metricVersion !== metric.version ||
        Object.entries(input).some(
          ([field, value]) => existing[field as keyof AlertRuleInput] !== value,
        )
      const next = {
        ...input,
        id: ruleId,
        metricVersion: metric.version,
        state: reset ? this.initial(input, Date.now()) : existing.state,
      }
      return {
        ...subscription,
        rules: [...subscription.rules.filter((rule) => rule.id !== ruleId), next],
      }
    })
    return { id: ruleId }
  }

  async remove(principal: CurrentAdmin, id: string) {
    this.assertEnabled()
    await this.change(principal, (subscription) => ({
      ...subscription,
      rules: subscription.rules.filter((rule) => rule.id !== id),
    }))
  }

  async notifications(principal: CurrentAdmin): Promise<ActivityNotification[]> {
    if (!this.enabled) return []
    const { events } = await this.load(principal)
    if (!events.length) return []
    const charts = await this.charts(principal, new Set(events.map((event) => event.chartId)))
    return events.flatMap((event) => {
      const metric = charts.get(event.chartId)
      if (!metric || metric.version !== event.metricVersion) return []
      const { chart, filters, canOpenRecords } = metric
      return [
        {
          id: event.id,
          kind: event.kind,
          at: event.at,
          read: false,
          value: event.value,
          threshold: event.threshold,
          metric: this.metric(chart),
          ...(canOpenRecords && !Object.hasOwn(filters, chart.dateField)
            ? {
                filters: {
                  ...filters,
                  [chart.dateField]: {
                    operator: 'between' as const,
                    from: new Date(event.at - alertStepMillis(event.step)).toISOString(),
                    to: new Date(event.at - 1).toISOString(),
                  },
                },
              }
            : {}),
        },
      ]
    })
  }

  check(now = Date.now()) {
    this.running ??= this.evaluate(now).finally(() => {
      this.running = undefined
    })
    return this.running
  }

  private async evaluate(now: number) {
    const store = this.options.configStore
    const resolve = analyticsAlertResolver(this.options)
    if (!store?.compareAndSet || !resolve) return
    for (const row of await store.list('global', this.scopeId)) {
      if (!row.key.startsWith(PREFIX)) continue
      const parsed = subscriptionZ.safeParse(row.value)
      if (!parsed.success) continue
      const subscription = parsed.data
      const due = subscription.rules.filter(
        (rule) => rule.enabled && rule.state.lastWindow + alertStepMillis(rule.step) <= now,
      )
      if (!due.length) continue
      try {
        const principal = await resolveTransferIdentity(
          this.admin,
          resolve,
          subscription.owner,
          subscription.tenantId,
        )
        if (!principal || row.key !== this.key(principal)) continue
        const ids = new Set(due.map((rule) => rule.chartId))
        const charts = await this.charts(principal, ids)
        const events = [...subscription.events]
        let changed = false
        const rules: Subscription['rules'] = []
        for (const rule of subscription.rules) {
          const metric = charts.get(rule.chartId)
          if (!rule.enabled || !metric || metric.version !== rule.metricVersion) {
            rules.push(rule)
            continue
          }
          const { chart, filters, resource } = metric
          const duration = alertStepMillis(rule.step)
          const closed = Math.floor(now / duration) * duration
          const filter = new Filter(filters, resource)
          let state = rule.state
          // Evaluate only the recent closed windows needed for a new incident after downtime.
          const first = Math.max(
            state.lastWindow + duration,
            closed - (rule.consecutive - 1) * duration,
          )
          for (let end = first; end <= closed; end += duration) {
            let value: number | null
            try {
              const result = await this.admin.analytics.query(
                resource,
                filter,
                {
                  dateField: chart.dateField,
                  field: chart.field,
                  metric: chart.metric,
                  step: rule.step,
                  from: new Date(end - duration),
                  to: new Date(end - 1),
                },
                principal,
              )
              const measured = result.series.find((series) => series.key === '__total__')?.points[0]
                ?.value
              const aggregate = measured ?? (chart.metric === 'count' ? 0 : null)
              value =
                !result.truncated && aggregate !== null && Number.isFinite(aggregate)
                  ? aggregate
                  : null
            } catch {
              if (!state.failed) {
                this.admin.logger.error('Could not measure analytics alert', { alertId: rule.id })
                state = { ...state, failed: true }
              }
              break
            }
            const outcome = evaluateAlertWindow(rule, state, end, value)
            state = outcome.state
            if (outcome.notice && value !== null) {
              events.push({
                id: uuidv7(),
                chartId: chart.id,
                metricVersion: metric.version,
                at: end,
                kind: outcome.notice,
                step: rule.step,
                value,
                threshold: rule.threshold,
              })
            }
          }
          changed ||= state !== rule.state
          rules.push({ ...rule, state })
        }
        if (changed) {
          await store.compareAndSet('global', this.scopeId, row.key, row.value, {
            ...subscription,
            rules,
            events: events.sort((a, b) => a.at - b.at).slice(-MAX_EVENTS),
          })
        }
      } catch {
        this.admin.logger.error('Could not evaluate analytics alert subscription')
      }
    }
  }

  private async charts(principal: CurrentAdmin, ids?: Set<string>) {
    const store = tenantConfigStore(this.options.configStore!, this.admin, principal)
    const parsed = dashboardBlobZ.safeParse(await store.get('global', null, dashboardConfigKey))
    const metrics = await Promise.all(
      (parsed.success ? parsed.data.charts : []).map(async (chart) => {
        if (chart.groupBy || (ids && !ids.has(chart.id))) return []
        if (!(await this.admin.canAccess(chart.resource, 'list', principal))) return []
        try {
          const resource = this.admin.resourceForPrincipal(chart.resource, principal)
          if (!resource.supportsTimeSeries()) return []
          const allowed = await this.admin.accessiblePropertyPaths(resource, principal)
          if (
            ![chart.dateField, ...(chart.field ? [chart.field] : [])].every((path) =>
              allowed.has(path),
            )
          )
            return []
          const filters = filterMapZ.parse(new Filter(chart.filters, resource).toJSON())
          await assertTransferFilters(this.admin, resource, filters, principal)
          const scope = resolveAnalyticsScope(resource, principal)
          const version = transferDigest(
            stableStringify([
              chart.resource,
              chart.dateField,
              chart.metric,
              chart.field,
              filters,
              scope,
            ]),
          )
          const dates = resource
            .decorate()
            .propertiesForView('filter')
            .some((property) => property.path() === chart.dateField)
          const canOpenRecords = dates && !resource.decorate().options.analytics?.scope
          return [[chart.id, { chart, filters, resource, version, canOpenRecords }] as const]
        } catch (error) {
          if (
            error instanceof ForbiddenException ||
            error instanceof ForbiddenError ||
            error instanceof ResourceNotFoundError
          )
            return []
          throw error
        }
      }),
    )
    return new Map(metrics.flat())
  }

  private initial(rule: AlertRuleInput, now: number) {
    const duration = alertStepMillis(rule.step)
    return { lastWindow: Math.floor(now / duration) * duration, streak: 0, active: false }
  }

  private metric(chart: ChartDef): AlertMetric {
    return { id: chart.id, title: chart.title, resourceId: chart.resource }
  }

  private key(principal: CurrentAdmin) {
    return (
      PREFIX +
      transferDigest(
        stableStringify([
          this.scopeId,
          principal.id,
          this.admin.tenantContext(principal)?.tenantId,
        ]),
      )
    )
  }

  private get scopeId() {
    const namespace = this.admin.options.tenancy?.namespace ?? this.admin.rootPath
    return 'modern-admin-analytics-alerts-' + transferDigest(namespace)
  }

  private empty(principal: CurrentAdmin): Subscription {
    return {
      owner: principal.id,
      tenantId: this.admin.tenantContext(principal)?.tenantId,
      rules: [],
      events: [],
    }
  }

  private async load(principal: CurrentAdmin) {
    const parsed = subscriptionZ.safeParse(
      await this.options.configStore!.get('global', this.scopeId, this.key(principal)),
    )
    return parsed.success ? parsed.data : this.empty(principal)
  }

  private async change(
    principal: CurrentAdmin,
    update: (subscription: Subscription) => Subscription,
  ) {
    const store = this.options.configStore!
    const key = this.key(principal)
    for (let attempt = 0; attempt < 5; attempt++) {
      const raw = await store.get('global', this.scopeId, key)
      const parsed = subscriptionZ.safeParse(raw)
      if (raw != null && !parsed.success) throw new BadRequestException()
      const next = update(parsed.success ? parsed.data : this.empty(principal))
      if (await store.compareAndSet!('global', this.scopeId, key, raw ?? undefined, next)) return
    }
    throw new ConflictException()
  }

  private assertEnabled() {
    if (!this.enabled) throw new ServiceUnavailableException()
  }
}
