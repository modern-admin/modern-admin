import { dashboardBlobZ, uuidv7, type ChartDefInput, type TimeRange } from '@modern-admin/core'
import { PrismaAnalyticsRollupStore } from '@modern-admin/system-prisma'
import { prisma } from './db.js'
import { DEMO_PROBES_RESOURCE, demoDashboardEnabled } from './demo-probes.module.js'

const hour = 3_600_000
const day = 24 * hour
const services = ['API', 'Search', 'Payments'] as const
const demoKey = { scope: 'global', scopeId: '', key: 'demo:dashboard:v1' }
const dashboardKey = { ...demoKey, key: 'dashboard:v1' }
const sampleInterval = 5 * 60_000

function probeSamples(start: number, end: number) {
  const samples: {
    id: string
    service: (typeof services)[number]
    observedAt: Date
    available: boolean
    latencyMs: number
    uptimeSec: number
    batteryPct: number
  }[] = []
  const fineStart = end - day + sampleInterval
  function addSamplesAt(time: number) {
    const minute = Math.floor((time % day) / 60_000)
    for (const [index, service] of services.entries()) {
      // One missed interval, and staggered outages for the state history.
      if (index === 1 && minute >= 14 * 60 && minute < 14 * 60 + 15) continue
      const outage = 8 * 60 + 45 * index
      const available = minute < outage || minute >= outage + 20
      samples.push({
        id: uuidv7(),
        service,
        observedAt: new Date(time),
        available,
        latencyMs: Math.round(
          40 + 25 * index + 20 * (1 + Math.sin(minute / 33)) + (available ? 0 : 240),
        ),
        uptimeSec: Math.max(0, (time - start) / 1000 - (index + 1) * 120),
        batteryPct: Math.round((100 - (minute / 1440) * (18 + 5 * index)) * 10) / 10,
      })
    }
  }
  for (let time = start; time < fineStart; time += hour) addSamplesAt(time)
  for (let time = fineStart; time <= end; time += sampleInterval) addSamplesAt(time)
  return samples
}

type DemoChart = Omit<
  ChartDefInput,
  'id' | 'resource' | 'dateField' | 'timeRange' | 'createdAt' | 'updatedAt' | 'groupId'
>

const probeCharts: DemoChart[] = [
  {
    title: 'Checks',
    visualisation: 'kpi',
    metric: 'count',
    step: 'all',
    comparePrevious: true,
    layout: { x: 0, y: 0, w: 4, h: 5 },
  },
  {
    title: 'Mean latency',
    visualisation: 'line',
    metric: 'avg',
    field: 'latencyMs',
    step: 'day',
    format: { suffix: ' ms' },
    layout: { x: 4, y: 0, w: 8, h: 6 },
  },
  {
    title: 'Checks by day',
    visualisation: 'area',
    metric: 'count',
    step: 'day',
    layout: { x: 0, y: 6, w: 6, h: 7 },
  },
  {
    title: 'Checks by service',
    visualisation: 'bar',
    metric: 'count',
    step: 'day',
    groupBy: 'service',
    layout: { x: 6, y: 6, w: 6, h: 7 },
  },
]

const percent = { style: 'percent', decimals: 2 } as const
const availabilityScale = { min: 0, max: 1 }

const monitoringCharts: DemoChart[] = [
  {
    title: 'API uptime',
    visualisation: 'stat',
    metric: 'last',
    field: 'uptimeSec',
    step: 'hour',
    filters: { service: { operator: 'eq', value: 'API' } },
    format: { style: 'duration' },
    layout: { x: 0, y: 0, w: 4, h: 5 },
  },
  {
    title: 'Availability',
    visualisation: 'gauge',
    metric: 'avg',
    field: 'available',
    step: 'all',
    format: percent,
    scale: availabilityScale,
    layout: { x: 4, y: 0, w: 4, h: 5 },
  },
  {
    title: 'Battery level',
    visualisation: 'barGauge',
    metric: 'last',
    field: 'batteryPct',
    groupBy: 'service',
    step: 'all',
    scale: { min: 0, max: 100 },
    format: { suffix: '%' },
    layout: { x: 8, y: 0, w: 4, h: 5 },
  },
  {
    title: 'Service checks',
    visualisation: 'statusHistory',
    metric: 'min',
    field: 'available',
    groupBy: 'service',
    step: '15m',
    layout: { x: 0, y: 5, w: 6, h: 6 },
  },
  {
    title: 'Service states',
    visualisation: 'stateTimeline',
    metric: 'min',
    field: 'available',
    groupBy: 'service',
    step: '15m',
    layout: { x: 6, y: 5, w: 6, h: 6 },
  },
  {
    title: 'P95 latency',
    visualisation: 'heatmap',
    metric: 'p95',
    field: 'latencyMs',
    groupBy: 'service',
    step: '15m',
    format: { suffix: ' ms' },
    layout: { x: 0, y: 11, w: 12, h: 6 },
  },
]

export async function seedDemoDashboard(): Promise<void> {
  const now = new Date()
  const timestamp = now.toISOString()
  const end = Math.floor(+now / sampleInterval) * sampleInterval
  const start = Math.floor(end / day) * day - 13 * day

  await prisma.$transaction(async (tx) => {
    await tx.demoProbe.createMany({ data: probeSamples(start, end), skipDuplicates: true })
    const marker = await tx.maConfig.createMany({
      data: { id: uuidv7(), ...demoKey, value: 2 },
      skipDuplicates: true,
    })
    if (!marker.count) {
      const installed = await tx.maConfig.updateMany({
        where: { ...demoKey, value: { equals: true } },
        data: { value: 2 },
      })
      if (!installed.count) return
    }

    const dashboard = await tx.maConfig.findUnique({ where: { scope_scopeId_key: dashboardKey } })
    const { charts, groups } = dashboardBlobZ.parse(
      dashboard?.value ?? { version: 1, charts: [], groups: [] },
    )

    if (!marker.count) {
      // Prior demo installs used the previous full UTC day. Move only
      // ranges that still match those defaults, preserving custom edits.
      const legacyCharts = charts.map((chart) => {
        if (chart.resource !== DEMO_PROBES_RESOURCE || chart.timeRange.preset !== 'custom')
          return chart
        const originalLastDay = Math.floor(Date.parse(chart.createdAt) / day) * day - day
        const isoDay = (time: number) => new Date(time).toISOString().slice(0, 10)
        if (chart.timeRange.to !== isoDay(originalLastDay)) return chart
        let preset: '24h' | '7d'
        if (chart.timeRange.from === chart.timeRange.to) preset = '24h'
        else if (chart.timeRange.from === isoDay(originalLastDay - 6 * day)) preset = '7d'
        else return chart
        return { ...chart, timeRange: { preset }, updatedAt: timestamp }
      })
      if (dashboard && legacyCharts.some((chart, index) => chart !== charts[index])) {
        await tx.maConfig.update({
          where: { id: dashboard.id, updatedAt: dashboard.updatedAt },
          data: { value: dashboardBlobZ.parse({ version: 1, charts: legacyCharts, groups }) },
        })
      }
      return
    }

    const addGroup = (name: string) => {
      const group = {
        id: uuidv7(),
        name,
        order: Math.max(-1, ...groups.map((item) => item.order)) + 1,
        createdAt: timestamp,
        updatedAt: timestamp,
      }
      groups.push(group)
      return group.id
    }
    if (charts.length && !groups.length) addGroup('Dashboard')

    const addCharts = (groupId: string, definitions: DemoChart[], timeRange: TimeRange) =>
      definitions.map((chart, order) => ({
        ...chart,
        id: uuidv7(),
        groupId,
        resource: DEMO_PROBES_RESOURCE,
        dateField: 'observedAt',
        timeRange,
        order,
        createdAt: timestamp,
        updatedAt: timestamp,
      }))

    const demoCharts = [
      ...addCharts(addGroup('Analytics'), probeCharts, { preset: '7d' }),
      ...addCharts(addGroup('Monitoring'), monitoringCharts, { preset: '24h' }),
    ]
    const value = dashboardBlobZ.parse({ version: 1, charts: [...charts, ...demoCharts], groups })
    if (dashboard) {
      // A dashboard save during installation must stay intact. A failed
      // optimistic update rolls back the samples and the installation marker.
      await tx.maConfig.update({
        where: { id: dashboard.id, updatedAt: dashboard.updatedAt },
        data: { value },
      })
    } else {
      await tx.maConfig.create({ data: { id: uuidv7(), ...dashboardKey, value } })
    }
  })
  // Direct Prisma writes bypass the resource mutation hooks.
  await new PrismaAnalyticsRollupStore(prisma).invalidate(DEMO_PROBES_RESOURCE)
}

export async function seedDemoDashboardIfEnabled(): Promise<void> {
  if (demoDashboardEnabled) await seedDemoDashboard()
}
