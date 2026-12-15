import { afterEach, describe, expect, setSystemTime, test } from 'bun:test'
import {
  BaseProperty,
  Filter,
  ModernAdmin,
  MemoryAnalyticsRollupStore,
  chartDefZ,
  uuidv7,
  type ActionResponse,
  type RollupQuery,
  type RollupRow,
  type TimeSeriesQuery,
  type ResourceOptions,
  type TimeSeriesResult,
} from '../src'
import { FakeResource } from './_helpers/fake-adapter.js'

const day = 86400000
const from = new Date('2026-03-01T00:00:00Z')
const query: TimeSeriesQuery = {
  dateField: 'createdAt',
  step: 'day',
  metric: 'count',
  from,
  to: new Date(+from + day - 1),
}
const date = (i: number) => new Date(+from + i * day)
const group = (bucket: string, name: string, count: number, amount: number): RollupRow => ({
  bucket,
  dimensions: [name],
  count,
  nonNullCount: count,
  sum: count * amount,
  min: amount,
  max: amount,
})

class Events extends FakeResource {
  calls: RollupQuery[] = []
  direct = 0
  read: (q: RollupQuery) => Promise<RollupRow[]> = async (q) => [
    group(q.from.toISOString().slice(0, 10), 'ok', 1, 5),
  ]
  override async aggregateRollup(q: RollupQuery) {
    this.calls.push(q)
    return this.read(q)
  }
  override async aggregateTimeSeries(): Promise<TimeSeriesResult> {
    this.direct++
    return { series: [] }
  }
}

function setup(
  analytics: ResourceOptions['analytics'] = { rollups: true },
  store = new MemoryAnalyticsRollupStore(),
  properties: BaseProperty[] = [],
) {
  setSystemTime(date(10))
  const id = uuidv7()
  const resource = new Events({
    name: 'events',
    rows: [{ id, createdAt: from }],
    properties: [
      new BaseProperty({ path: 'id', isId: true }),
      new BaseProperty({ path: 'createdAt', type: 'datetime' }),
      new BaseProperty({ path: 'status', type: 'enum' }),
      new BaseProperty({ path: 'amount', type: 'number' }),
      new BaseProperty({ path: 'tenant', type: 'reference' }),
      ...properties,
    ],
  })
  const admin = new ModernAdmin({
    analyticsRollupStore: store,
    resources: [{ resource, options: { analytics } }],
  })
  const run = (q: Partial<TimeSeriesQuery> = {}, filters = {}, user = 'admin') =>
    admin.analytics.query(resource, new Filter(filters, resource), { ...query, ...q }, { id: user })
  return { run, admin, resource, id }
}
afterEach(() => setSystemTime())

describe('analytics rollups', () => {
  test('a warm query reads only the open hour and never stores partial windows', async () => {
    const { resource, run } = setup()
    setSystemTime(new Date('2026-03-03T02:25:00Z'))
    resource.read = async () => []
    const q = { to: new Date('2026-03-03T02:24:59.999Z') }
    await run(q)
    resource.calls = []
    const result = await run(q)
    expect(result.rollup?.cached).toBe(4)
    expect(resource.calls).toHaveLength(1)
    expect(resource.calls[0]?.from.toISOString()).toBe('2026-03-03T02:00:00.000Z')
    expect(resource.calls[0]?.until.toISOString()).toBe('2026-03-03T02:25:00.000Z')
    await run({ from: new Date(+from + 123), to: new Date(+from + 456) })
    expect(resource.calls.at(-1)?.from.getTime()).toBe(+from + 123)
  })

  test('consolidates closed hours into days and caches empty days', async () => {
    const { run, resource } = setup()
    resource.read = async (q) =>
      q.grain === 'hour' && +q.from === +from ? [group('2026-03-01T00', 'ok', 4, 1)] : []
    setSystemTime(new Date(+from + 23 * 3600000))
    await run({ to: new Date(Date.now() - 1) })
    setSystemTime(date(3))
    const result = await run({ to: new Date(+date(2) - 1) })
    expect(result.series[0]?.points).toEqual([{ date: '2026-03-01', value: 4 }])
    expect(resource.calls[1]?.from.toISOString()).toBe('2026-03-01T23:00:00.000Z')
    resource.calls = []
    await run({ to: new Date(+date(2) - 1) })
    expect(resource.calls).toHaveLength(0)
  })

  test('saved charts share a definition, rank across days, and weight averages', async () => {
    const { run, resource, admin } = setup()
    const chart = chartDefZ.parse({
      id: uuidv7(),
      createdAt: from.toISOString(),
      updatedAt: from.toISOString(),
      resource: 'events',
      visualisation: 'line',
      step: 'day',
      dateField: 'createdAt',
      metric: 'avg',
      field: 'amount',
      groupBy: 'status',
      timeRange: { preset: 'custom', from: '2026-03-01', to: '2026-03-02' },
    })
    admin.analytics.setCharts([chart])
    resource.read = async () => [
      group('2026-03-01', 'a', 9, 1),
      group('2026-03-01', 'b', 8, 3),
      group('2026-03-02', 'b', 8, 9),
      group('2026-03-02', 'c', 9, 7),
    ]
    await admin.analytics.refresh()
    const q = { to: new Date(+date(2) - 1), step: 'all' as const }
    const result = await run({ ...q, groupBy: 'status', topN: 1 })
    expect(result.series.map((s) => [s.key, s.points[0]?.value])).toEqual([
      ['b', 16],
      ['__other__', 18],
    ])
    const filtered = await run({ ...q, metric: 'avg', field: 'amount' }, { status: 'eq:b' })
    expect(filtered.series[0]?.points[0]?.value).toBe(6)
    expect(
      (await run({ ...q, metric: 'avg', field: 'amount' })).series[0]?.points[0]?.value,
    ).toBeCloseTo(168 / 34)
    expect(resource.calls).toHaveLength(1)
    await run(q, { amount: 'gt:5' })
    expect(resource.direct).toBe(1)
  })

  test('isolates tenants and applies the trusted predicate on cold reads', async () => {
    const { run, resource } = setup({
      rollups: true,
      scope: (principal) => ({
        key: principal!.id,
        filters: { tenant: { operator: 'in', values: [principal!.id] } },
      }),
    })
    await run({}, {}, 'one')
    await run({}, {}, 'two')
    await run({}, {}, 'one')
    expect(resource.calls.map((q) => q.filters.tenant)).toEqual([
      { operator: 'in', values: ['one'] },
      { operator: 'in', values: ['two'] },
    ])
  })

  test('changing a timestamp invalidates both days and keeps unrelated totals', async () => {
    const { run, admin, resource, id } = setup()
    const q = { to: new Date(+date(3) - 1) }
    await run(q)
    await admin.invoke({
      method: 'post',
      params: { resourceId: 'events', action: 'edit', recordId: id },
      payload: { createdAt: date(2) },
    })
    resource.calls = []
    await run(q)
    expect(resource.calls.map((q) => q.from)).toEqual([date(0), date(2)])
    await admin.analytics.rebuild('events', { from: '2026-03-02', to: '2026-03-02' })
    expect(resource.calls.at(-1)?.from).toEqual(date(1))
    expect((await run(q)).rollup?.cached).toBe(3)
  })

  test('a late fill cannot repopulate invalidated results, including across instances', async () => {
    const store = new MemoryAnalyticsRollupStore()
    const { run, resource } = setup(undefined, store)
    const other = setup(undefined, store)
    let resume!: () => void
    const blocked = new Promise<void>((resolve) => {
      resume = resolve
    })
    let entered!: () => void
    const ready = new Promise<void>((resolve) => {
      entered = resolve
    })
    resource.read = async () => {
      entered()
      await blocked
      return [group('2026-03-01', 'a', 999, 0)]
    }
    const pending = run()
    await ready
    await other.admin.analytics.invalidate('events')
    resume()
    await pending
    expect((await other.run()).series[0]?.points[0]?.value).toBe(1)
    expect(other.resource.calls).toHaveLength(1)
  })

  test.each([false, true])(
    'a cascade fences dependent rollups (failed hook: %s)',
    async (hookFails) => {
      const { run, resource, admin, id } = setup(undefined, undefined, [
        new BaseProperty({ path: 'postId', reference: 'posts' }),
      ])
      const customer = new FakeResource({ name: 'customers', rows: [{ id }] })
      const post = new FakeResource({
        name: 'posts',
        rows: [],
        properties: [new BaseProperty({ path: 'authorId', reference: 'customers' })],
      })
      let remaining = 1
      const deletion = customer.delete.bind(customer)
      customer.delete = async (customerId) => {
        await deletion(customerId)
        remaining = 0
      }
      admin.registerResources({
        resources: [
          {
            resource: customer,
            options: {
              actions: {
                delete: {
                  after: (response: ActionResponse) => {
                    if (hookFails) throw new Error('After hook failed')
                    return response
                  },
                },
              },
            },
          },
          post,
        ],
      })
      resource.read = async () => [group('2026-03-01', 'ok', remaining, 5)]
      expect((await run()).series[0]?.points[0]?.value).toBe(1)

      let release!: () => void
      const gate = new Promise<void>((resolve) => {
        release = resolve
      })
      let started!: () => void
      const ready = new Promise<void>((resolve) => {
        started = resolve
      })
      const coldDay = { from: date(1), to: new Date(+date(2) - 1) }
      const read = resource.read
      resource.read = async () => {
        const snapshot = remaining
        started()
        await gate
        return [group('2026-03-02', 'ok', snapshot, 5)]
      }
      const inFlight = run(coldDay)
      await ready
      try {
        const mutation = admin.invoke({
          method: 'post',
          params: { resourceId: 'customers', action: 'delete', recordId: id },
        })
        if (hookFails) await expect(mutation).rejects.toThrow('After hook failed')
        else await mutation
      } finally {
        resource.read = read
        release()
      }
      await inFlight
      expect((await run()).series[0]?.points[0]?.value).toBe(0)
      resource.read = async () => [group('2026-03-02', 'ok', remaining, 5)]
      expect((await run(coldDay)).series[0]?.points[0]?.value).toBe(0)
    },
  )

  test('a self-referencing cascade clears rollups outside the deleted parent date', async () => {
    const { run, resource, admin, id } = setup(undefined, undefined, [
      new BaseProperty({ path: 'parentId', reference: 'events' }),
    ])
    let remaining = 1
    const deletion = resource.delete.bind(resource)
    resource.delete = async (parentId) => {
      await deletion(parentId)
      remaining = 0
    }
    const childDay = { from: date(1), to: new Date(+date(2) - 1) }
    resource.read = async () => [group('2026-03-02', 'ok', remaining, 5)]
    expect((await run(childDay)).series[0]?.points[0]?.value).toBe(1)
    await admin.invoke({
      method: 'post',
      params: { resourceId: 'events', action: 'delete', recordId: id },
    })
    expect((await run(childDay)).series[0]?.points[0]?.value).toBe(0)
  })

  test('a change feed invalidates just the touched hours, and an unknown batch drops all', async () => {
    const { admin, resource, run } = setup()
    resource.read = async () => []
    const hours = { step: 'hour' as const }
    await run(hours)
    await admin.analytics.notifyChange('events', [
      { createdAt: new Date(+from + 1) },
      { createdAt: new Date(+from + 7200000) },
    ])
    resource.calls = []
    expect((await run(hours)).rollup).toMatchObject({ cached: 22, computed: 2 })
    expect(resource.calls.map((q) => q.from.getUTCHours())).toEqual([0, 2])
    await admin.analytics.notifyChange('events')
    expect((await run(hours)).rollup).toMatchObject({ cached: 0, computed: 24 })
  })

  test('maintenance fences late publications and refreshes recent days only once per day', async () => {
    const store = new MemoryAnalyticsRollupStore()
    const { admin, resource } = setup(
      {
        rollups: {
          granularity: ['day'],
          refresh: { backfillDays: 6, reprocessLastDays: 2 },
          precompute: [{ dateField: 'createdAt', metrics: [{ metric: 'count' }] }],
        },
      },
      store,
    )
    resource.read = async () => []
    await admin.analytics.refresh()
    const version = await store.version('events')
    resource.calls = []
    await admin.analytics.refresh({ maintenance: true })
    await admin.analytics.refresh({ maintenance: true })
    expect(resource.calls.map((q) => [q.from, q.until])).toEqual([[date(8), date(10)]])
    expect(await store.publish('events', version, [])).toBe(false)
    const current = await store.version('events')
    await store.prune('events', date(10), date(10))
    expect(await store.publish('events', current, [])).toBe(false)
  })

  test('manual plans, cardinality limits and unsupported metrics use exact fallback', async () => {
    const { run, resource } = setup({
      rollups: {
        mode: 'manual',
        maxGroups: 1,
        precompute: [
          { dateField: 'createdAt', dimensions: ['status'], metrics: [{ metric: 'count' }] },
        ],
      },
    })
    resource.read = async () => [group('2026-03-01', 'a', 2, 1), group('2026-03-01', 'b', 1, 1)]
    await run({ groupBy: 'status' })
    await run({ metric: 'avg', field: 'amount' })
    expect(resource.direct).toBe(2)
    expect(resource.calls).toHaveLength(1)
  })
})
