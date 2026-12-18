import type { AnalyticsAlertsService } from '@modern-admin/nest'
import type { IConfigStore } from '@modern-admin/core'
import { resolveCurrentAdmin } from './auth.js'
import { prisma } from './db.js'
import { DEMO_PROBES_RESOURCE } from './demo-probes.module.js'

const marker = 'demo:analytics-alert:v1'

export async function seedDemoAlert(
  alerts: AnalyticsAlertsService,
  store?: IConfigStore,
): Promise<void> {
  if (!store?.compareAndSet) return
  const demo = await prisma.maUser.findUnique({
    where: { email: process.env.DEMO_ADMIN_EMAIL ?? 'admin@example.com' },
    select: { id: true },
  })
  if (!demo) return
  const principal = await resolveCurrentAdmin(demo.id)
  if (!principal) return

  if (await store.get('user', demo.id, marker)) return
  const { metrics, rules } = await alerts.list(principal)
  const checks = metrics.find(
    (metric) => metric.resourceId === DEMO_PROBES_RESOURCE && metric.title === 'Checks',
  )
  if (!checks || !(await store.compareAndSet('user', demo.id, marker, undefined, true))) return
  if (rules.some((rule) => rule.chartId === checks.id)) return

  try {
    await alerts.save(principal, {
      chartId: checks.id,
      direction: 'below',
      threshold: 1,
      step: '5m',
      consecutive: 2,
      cooldownMinutes: 0,
      enabled: true,
    })
  } catch (error) {
    await store.delete('user', demo.id, marker)
    throw error
  }
}
