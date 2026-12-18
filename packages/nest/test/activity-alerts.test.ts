import { describe, expect, test } from 'bun:test'
import {
  BaseProperty,
  MemoryConfigStore,
  ModernAdmin,
  uuidv7,
  type AlertRuleInput,
  type CurrentAdmin,
  type Filter,
  type TimeSeriesQuery,
  type TimeSeriesResult,
} from '@modern-admin/core'
import { ActivityController } from '../src/activity.controller.js'
import { evaluateAlertWindow } from '../src/analytics-alert-state.js'
import { AnalyticsAlertsService } from '../src/analytics-alerts.service.js'
import { FakeDatabase, FakeResource } from './_helpers/fake-adapter.js'

const period = 5 * 60_000
const rule: AlertRuleInput = {
  chartId: uuidv7(),
  direction: 'above',
  threshold: 10,
  step: '5m',
  consecutive: 2,
  cooldownMinutes: 10,
  enabled: true,
}
const principal = { id: 'editor' }

describe('analytics alert windows', () => {
  test('uses consecutive samples, cooldown and recovery, preserving the distinction between gaps and zero', () => {
    const initial = { lastWindow: 0, streak: 0, active: false }
    const first = evaluateAlertWindow(rule, initial, period, 11)
    expect(first.notice).toBeUndefined()
    const gap = evaluateAlertWindow(rule, first.state, 2 * period, null)
    expect(gap.state).toMatchObject({ streak: 0, value: null })
    const resumed = evaluateAlertWindow(rule, gap.state, 3 * period, 15)
    const breach = evaluateAlertWindow(rule, resumed.state, 4 * period, 15)
    expect(breach.notice).toBe('breached')
    const waiting = evaluateAlertWindow(rule, breach.state, 5 * period, 16)
    expect(waiting.notice).toBeUndefined()
    const repeated = evaluateAlertWindow(rule, waiting.state, 6 * period, 19)
    expect(repeated.notice).toBe('breached')
    const missing = evaluateAlertWindow(rule, repeated.state, 7 * period, null)
    expect(missing.state.active).toBe(true)
    const recovered = evaluateAlertWindow(rule, missing.state, 8 * period, 0)
    expect(recovered).toMatchObject({ notice: 'recovered', state: { value: 0, active: false } })
    expect(evaluateAlertWindow(rule, recovered.state, 8 * period, 0).notice).toBeUndefined()
  })

  test('commits events once across workers and rechecks current access on every read', async () => {
    let allowed = true
    let measured = 17
    class MeasuredResource extends FakeResource {
      override properties() {
        return [
          ...super.properties(),
          new BaseProperty({ path: 'createdAt', type: 'datetime' }),
          new BaseProperty({ path: 'score', type: 'number' }),
        ]
      }

      override supportsTimeSeries() {
        return true
      }

      override async aggregateTimeSeries(
        _filter: Filter,
        query: TimeSeriesQuery,
      ): Promise<TimeSeriesResult> {
        expect(+query.to - +query.from).toBe(period - 1)
        return {
          series: [
            { key: '__total__', points: [{ date: query.from.toISOString(), value: measured }] },
          ],
        }
      }
    }
    const configStore = new MemoryConfigStore()
    const options = {
      adapters: [{ Database: FakeDatabase, Resource: MeasuredResource }],
      resources: [
        {
          resource: { name: 'metrics', rows: [] },
          options: { actions: { list: { isAccessible: () => allowed } } },
        },
      ],
      configStore,
      analyticsAlerts: {
        resolveCurrentAdmin: async (id: string): Promise<CurrentAdmin> => ({ id }),
      },
    }
    const admin = new ModernAdmin(options)
    await configStore.set('global', null, 'dashboard:v1', {
      version: 1,
      charts: [
        {
          id: rule.chartId,
          title: 'Volume',
          visualisation: 'kpi',
          resource: 'metrics',
          dateField: 'createdAt',
          field: 'score',
          metric: 'sum',
          step: 'all',
          timeRange: { preset: '7d' },
          createdAt: new Date(0).toISOString(),
          updatedAt: new Date(0).toISOString(),
        },
      ],
    })
    const first = new AnalyticsAlertsService(admin, options)
    const second = new AnalyticsAlertsService(admin, options)
    const separateApp = new AnalyticsAlertsService(
      new ModernAdmin({ ...options, rootPath: '/other-admin' }),
      options,
    )
    const { id } = await first.save(principal, rule)
    expect((await separateApp.list(principal)).rules).toEqual([])
    const subscription = [...configStore.entries.values()].find(({ key }) =>
      key.startsWith('analytics-alerts:'),
    )
    const start = (subscription?.value as { rules: [{ state: { lastWindow: number } }] }).rules[0]
      .state.lastWindow
    await separateApp.check(start + 2 * period)
    expect((await first.list(principal)).rules[0]).toMatchObject({ state: 'waiting' })
    await first.check(start + period)
    expect((await first.list(principal)).rules[0]).toMatchObject({
      state: 'confirming',
      value: 17,
    })
    expect(await first.notifications(principal)).toEqual([])
    await Promise.all([first.check(start + 2 * period), second.check(start + 2 * period)])
    const notices = await first.notifications(principal)
    expect(notices).toHaveLength(1)
    expect(notices[0]).toMatchObject({
      kind: 'breached',
      value: 17,
      filters: {
        createdAt: {
          from: new Date(start + period).toISOString(),
          to: new Date(start + 2 * period - 1).toISOString(),
        },
      },
    })
    measured = 0
    await first.check(start + 3 * period)
    expect((await first.notifications(principal)).map((item) => item.kind)).toEqual([
      'breached',
      'recovered',
    ])
    expect(await first.notifications({ id: 'another-admin' })).toEqual([])
    allowed = false
    expect(await first.notifications(principal)).toEqual([])
    expect((await first.list(principal)).rules[0]).toMatchObject({ state: 'unavailable' })
    allowed = true
    await first.remove(principal, id)
    expect((await first.list(principal)).rules).toEqual([])
    expect(await first.notifications(principal)).toHaveLength(2)
  })
})

test('activity read markers persist independently for each authenticated account', async () => {
  const configStore = new MemoryConfigStore()
  const options = { configStore }
  const admin = new ModernAdmin()
  const service = new AnalyticsAlertsService(admin, options)
  const controllers = [
    new ActivityController(admin, options, service, {} as never),
    new ActivityController(admin, options, service, {} as never),
  ]
  const item = { id: uuidv7(), at: Date.now() }
  await controllers[0]!.markRead({ items: [item] }, { currentAdmin: principal, headers: {} })
  await controllers[1]!.markRead(
    { items: [{ ...item, at: item.at - 1 }] },
    { currentAdmin: principal, headers: {} },
  )
  expect(await configStore.list('user', principal.id)).toMatchObject([{ value: [item] }])
  expect(await configStore.list('user', 'other')).toEqual([])
})
