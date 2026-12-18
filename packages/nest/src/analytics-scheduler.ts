import { Inject, Injectable, Optional, type OnModuleDestroy } from '@nestjs/common'
import { dashboardBlobZ, type ChartDef, type ModernAdmin } from '@modern-admin/core'
import { CronService } from '@modern-admin/queue'
import type { ModernAdminModuleOptions } from './module.js'
import { MODERN_ADMIN, MODERN_ADMIN_OPTIONS } from './tokens.js'
import { tenantConfigStore } from './tenant-config.js'

/** Bootstrap and dashboard writes only enqueue work. A recurring run also
 * discovers dashboard updates made on another replica or during downtime. */
@Injectable()
export class AnalyticsScheduler implements OnModuleDestroy {
  private timer?: ReturnType<typeof setInterval>
  private running?: Promise<void>
  private requested = false
  private maintenance = false
  private closed = false
  private revision = 0

  constructor(
    @Inject(MODERN_ADMIN) private readonly admin: ModernAdmin,
    @Inject(MODERN_ADMIN_OPTIONS) private readonly options: ModernAdminModuleOptions,
    @Optional() @Inject(CronService) private readonly cron?: CronService,
  ) {
    if (admin.options.tenancy && options.configStore) {
      const store = options.configStore
      admin.analytics.setTenantChartResolver(async (principal) => {
        const scopedStore = tenantConfigStore(store, admin, principal)
        const result = dashboardBlobZ.safeParse(
          await scopedStore.get('global', null, 'dashboard:v1'),
        )
        return result.success ? result.data.charts : []
      })
    }
  }

  start() {
    if (!this.admin.analytics.enabled) return
    this.schedule()
    if (this.options.analyticsCron === false) return
    if (this.cron) {
      this.cron.register({
        name: 'modern-admin-analytics-rollups',
        cron: this.options.analyticsCron ?? '5 * * * *',
        skipIfRunning: true,
        opts: { attempts: 3, backoff: { type: 'exponential', delay: 10000 } },
        handler: () => this.request(true),
      })
    } else {
      this.timer = setInterval(() => this.schedule(true), 3600000)
      this.timer.unref?.()
    }
  }

  dashboardSaved(charts: ChartDef[]) {
    this.revision++
    this.admin.analytics.setCharts(charts)
    if (this.admin.analytics.enabled) return this.schedule()
  }

  private schedule(maintenance = false) {
    return this.request(maintenance).catch((error) =>
      this.admin.logger.error('Analytics backfill failed', { error }),
    )
  }
  private request(maintenance: boolean) {
    this.requested = true
    this.maintenance ||= maintenance
    this.running ??= this.drain().finally(() => {
      this.running = undefined
      if (this.requested && !this.closed) this.schedule()
    })
    return this.running
  }
  private async drain() {
    while (this.requested && !this.closed) {
      this.requested = false
      const maintenance = this.maintenance
      this.maintenance = false
      const revision = this.revision
      if (this.options.configStore && !this.admin.options.tenancy) {
        const raw = await this.options.configStore.get('global', null, 'dashboard:v1')
        if (revision !== this.revision) {
          this.maintenance ||= maintenance
          continue
        }
        const parsed = dashboardBlobZ.safeParse(raw)
        this.admin.analytics.setCharts(parsed.success ? parsed.data.charts : [])
      }
      await this.admin.analytics.refresh({ maintenance })
    }
  }
  async onModuleDestroy() {
    this.closed = true
    clearInterval(this.timer)
    await this.running?.catch(() => undefined)
  }
}
