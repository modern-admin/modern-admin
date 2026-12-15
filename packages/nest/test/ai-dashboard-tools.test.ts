import { describe, expect, test } from 'bun:test'
import { z } from 'zod/v4'
import {
  BaseProperty,
  ModernAdmin,
  chartDefZ,
  chartVisualisationZ,
  createMemorySystem,
  dashboardBlobZ,
  EMPTY_DASHBOARD,
  usesWholeRange,
  uuidv7,
  type DashboardBlob,
  type Filter,
  type TimeSeriesQuery,
} from '@modern-admin/core'
import { buildAiAssistantTools } from '../src/ai-assistant-tools.js'
import { AssistantPresenter } from '../src/ai-presentation.js'
import { AiAssistantService } from '../src/ai-assistant.service.js'
import type { AiUiAction } from '../src/ai-assistant.types.js'
import type { LlmTool } from '../src/llm-provider.js'
import { FakeResource } from './_helpers/fake-adapter.js'

class Metrics extends FakeResource {
  queries: { filter: Filter; query: TimeSeriesQuery }[] = []
  override supportsTimeSeries() {
    return true
  }
  override properties() {
    return [
      ...super.properties(),
      new BaseProperty({
        path: this.id() === 'orders' ? 'paidAt' : 'observedAt',
        type: 'datetime',
      }),
      new BaseProperty({ path: 'latency', type: 'float' }),
      new BaseProperty({ path: 'available', type: 'boolean' }),
      new BaseProperty({ path: 'serviceId', type: 'uuid' }),
      new BaseProperty({ path: 'service', type: 'reference', reference: 'services' }),
      new BaseProperty({ path: 'secret', type: 'number' }),
    ]
  }
  override async aggregateTimeSeries(filter: Filter, query: TimeSeriesQuery) {
    this.queries.push({ filter, query })
    return { series: [{ key: 's1', points: [{ date: '2026-03-05', value: 42 }] }], sql: 'private' }
  }
}

function call(tools: Record<string, LlmTool>, name: string, input: unknown = {}) {
  const execute = tools[name]!.execute as (
    arg: unknown,
  ) => Promise<Record<string, unknown> & { id?: string }>
  return execute(input)
}

function fixture(initial: DashboardBlob = EMPTY_DASHBOARD, excludeResourceIds = ['excluded']) {
  let blob = initial
  const metrics = new Metrics({ name: 'metrics', rows: [] })
  const admin = new ModernAdmin({
    resources: [
      { resource: metrics, options: { properties: { secret: { isAccessible: false } } } },
      new Metrics({ name: 'orders', rows: [] }),
      new FakeResource({ name: 'services', rows: [] }),
      new Metrics({ name: 'excluded', rows: [] }),
      {
        resource: new Metrics({ name: 'blocked', rows: [] }),
        options: { actions: { list: { isAccessible: false } } },
      },
    ],
  })
  const uiActions: AiUiAction[] = []
  const { tools } = buildAiAssistantTools({
    admin,
    currentAdmin: { id: 'u', role: 'admin' },
    excludeResourceIds,
    dashboardWritable: true,
    uiActions,
    dashboardStore: {
      load: async () => blob,
      save: async (_, next) => {
        blob = dashboardBlobZ.parse(JSON.parse(JSON.stringify(next)))
      },
    },
  })
  return {
    tools,
    metrics,
    uiActions,
    read: () => blob,
    run: (name: string, input?: unknown) => call(tools, name, input),
  }
}

const basic = {
  title: 'Checks',
  resource: 'metrics',
  visualisation: 'line',
  dateField: 'observedAt',
  metric: 'count',
  step: 'day',
}
const custom = { preset: 'custom', from: '2026-03-01', to: '2026-03-05' }
const left = { x: 0, y: 0, w: 6, h: 5 }
const right = { ...left, x: 6 }

describe('AI dashboard tools', () => {
  test('exposes every editable ChartDef field in provider schemas and round trips all visualisations even in one parallel step', async () => {
    const { tools, run, read } = fixture()
    const keys = Object.keys(chartDefZ.shape)
      .filter((k) => !['createdAt', 'updatedAt', 'id'].includes(k))
      .sort()
    for (const [name, tool] of Object.entries(tools)) {
      if (!name.includes('dashboard')) continue
      const schema = z.toJSONSchema(tool.inputSchema as z.ZodType, { io: 'input' })
      if (name === 'create_dashboard_chart')
        expect(Object.keys(schema.properties!).sort()).toEqual(keys)
      if (name === 'update_dashboard_chart')
        expect(
          Object.keys((schema.properties!.patch as { properties: object }).properties).sort(),
        ).toEqual(keys)
    }
    const results = await Promise.all(
      chartVisualisationZ.options.map((visualisation) =>
        run('create_dashboard_chart', {
          ...basic,
          visualisation,
          step: usesWholeRange(visualisation) ? 'all' : 'minute',
          timeRange: '1h',
        }),
      ),
    )
    expect(results.every((r) => r.ok)).toBeTrue()
    expect(read().charts.map((c) => c.visualisation)).toEqual(chartVisualisationZ.options)
    expect(read().charts.every((c) => c.id[14] === '7' && c.timeRange.preset === '1h')).toBeTrue()
  })

  test('reads and edits custom windows, filters, colors, layout, comparison and transforms without resetting other fields', async () => {
    const { read, run } = fixture()
    const input = {
      ...basic,
      metric: 'p95',
      field: 'latency',
      step: 'hour',
      timeRange: custom,
      layout: left,
      order: 7,
      width: 'full',
      missingValues: 'previous',
      refreshSeconds: 15,
      filters: {
        name: { operator: 'in', values: ['a', 'b'] },
        latency: { operator: 'between', from: '10', to: '50' },
        available: { operator: 'eq', value: true },
      },
      quickFilters: ['name', 'serviceId'],
      transform: [{ op: 'divide', value: 1000 }],
      format: { style: 'duration', decimals: 2 },
      series: { __total__: { color: '#abcd12' } },
      thresholds: { base: '#abcdef', steps: [{ from: 5, color: '#ff0000' }] },
      comparePrevious: true,
      topN: 4,
    }
    const { id } = await run('create_dashboard_chart', input)
    expect((await run('list_dashboard_charts')).charts).toMatchObject([
      { ...input, id, effectiveLayout: left },
    ])
    const update = (patch: unknown) => run('update_dashboard_chart', { id, patch })
    const first = read().charts[0]!
    expect(await update({ title: 'Response' })).toMatchObject({ ok: true })
    expect(read().charts[0]).toEqual({
      ...first,
      title: 'Response',
      updatedAt: read().charts[0]!.updatedAt,
    })
    expect(await update({ groupBy: 'serviceId', series: { s1: { color: '#123' } } })).toMatchObject(
      { ok: true },
    )
    expect(read().charts[0]).toMatchObject({
      groupByLabelResource: 'services',
      comparePrevious: false,
      series: { s1: { color: '#123' } },
    })
    const result = await update({
      visualisation: 'gauge',
      step: 'all',
      groupBy: null,
      metric: 'avg',
      field: 'available',
      scale: { min: 0, max: 1 },
      format: { style: 'percent' },
      layout: right,
    })
    expect(result.ok).toBeTrue()
    expect(read().charts[0]).toMatchObject({
      layout: right,
      scale: { min: 0, max: 1 },
      field: 'available',
      format: { style: 'percent' },
    })
    expect(
      await update({
        metric: 'count',
        layout: null,
        field: null,
        series: null,
        format: null,
        scale: null,
        thresholds: null,
        filters: {},
        quickFilters: [],
        transform: [],
        refreshSeconds: null,
      }),
    ).toMatchObject({ ok: true })
    const final = read().charts[0]!
    expect(final).toMatchObject({ filters: {}, quickFilters: [], transform: [] })
    for (const key of [
      'groupBy',
      'groupByLabelResource',
      'field',
      'scale',
      'series',
      'format',
      'layout',
      'thresholds',
      'refreshSeconds',
    ])
      expect(final).not.toHaveProperty(key)
  })

  test('uses the new resource on edits and rejects invalid settings without saving or refreshing', async () => {
    const { read, run, uiActions } = fixture()
    const { id } = await run('create_dashboard_chart', basic)
    const saved = read()
    for (const patch of [
      { resource: 'orders' },
      { resource: 'excluded' },
      { resource: 'blocked' },
      { dateField: 'name' },
      { field: 'secret', metric: 'sum' },
      { metric: 'last' },
      { groupId: uuidv7() },
      { topN: 51 },
      { quickFilters: ['private'] },
      { filters: { secret: 1 } },
      { groupBy: 'unknown' },
      { timeRange: { ...custom, from: '2026-04-01' } },
      { layout: { ...left, x: 8 } },
      { visualisation: 'gauge' },
      { groupBy: 'name', comparePrevious: true },
      { id: uuidv7() },
    ]) {
      expect(await run('update_dashboard_chart', { id, patch })).toMatchObject({ ok: false })
      expect(read()).toBe(saved)
    }
    expect(uiActions).toEqual([{ kind: 'refresh', target: 'dashboard' }])
    expect(
      await run('update_dashboard_chart', {
        id,
        patch: { resource: 'orders', dateField: 'paidAt' },
      }),
    ).toMatchObject({ ok: true })
    expect(read().charts[0]?.dateField).toBe('paidAt')
  })

  test('exposes scoped source fields and previews only aggregates using the chart window, filters and effective step', async () => {
    const { run, metrics } = fixture()
    expect((await run('describe_dashboard_resource')).resources).toEqual([
      { resource: 'metrics', dateFields: ['observedAt'] },
      { resource: 'orders', dateFields: ['paidAt'] },
    ])
    const metadata = await run('describe_dashboard_resource', { resource: 'metrics' })
    expect(JSON.stringify(metadata)).not.toContain('secret')
    expect(metadata.fields).toContainEqual(
      expect.objectContaining({ path: 'serviceId', reference: 'services', groupBy: true }),
    )
    const { id } = await run('create_dashboard_chart', {
      ...basic,
      groupBy: 'serviceId',
      metric: 'avg',
      field: 'available',
      topN: 3,
      step: 'second',
      timeRange: custom,
      filters: { name: { operator: 'eq', value: 'api' } },
    })
    const result = await run('preview_dashboard_chart', { id })
    expect(result.series).toEqual([
      { key: 's1', count: 1, latest: [{ date: '2026-03-05', value: 42 }] },
    ])
    expect(result).not.toHaveProperty('sql')
    expect(metrics.queries[0]!.query).toMatchObject({
      step: 'hour',
      groupBy: 'serviceId',
      metric: 'avg',
      field: 'available',
      topN: 3,
      from: new Date('2026-03-01'),
      to: new Date('2026-03-05T23:59:59.999Z'),
    })
    expect(metrics.queries[0]!.filter.get('name')?.value).toBe('api')
  })

  test('does not disclose excluded label resources or erase them on a title edit', async () => {
    const original = fixture()
    const { id } = await original.run('create_dashboard_chart', { ...basic, groupBy: 'serviceId' })
    expect(original.read().charts[0]!.groupByLabelResource).toBe('services')
    const { run, read } = fixture(original.read(), ['services'])
    const result = [
      await run('describe_dashboard_resource', { resource: 'metrics' }),
      await run('list_dashboard_charts'),
      await run('update_dashboard_chart', { id, patch: { title: 'Updated' } }),
      await run('create_dashboard_chart', { ...basic, groupBy: 'serviceId' }),
    ]
    expect(JSON.stringify(result)).not.toContain('services')
    expect(read().charts[0]).toMatchObject({ title: 'Updated', groupByLabelResource: 'services' })
    expect(read().charts[1]!.groupByLabelResource).toBeUndefined()
  })

  test('keeps unavailable chart data out of tool results and skips analytics', async () => {
    const now = new Date().toISOString()
    const charts = ['excluded', 'blocked', 'metrics'].map((resource) =>
      chartDefZ.parse({
        ...basic,
        id: uuidv7(),
        resource,
        createdAt: now,
        updatedAt: now,
        timeRange: custom,
        filters: { secret: { operator: 'eq', value: 42 } },
        series: { private: { color: '#abc' } },
      }),
    )
    const { run, metrics } = fixture({ version: 1, charts, groups: [] })
    const result = await run('list_dashboard_charts')
    expect(result.charts).toMatchObject(charts.map(({ id }) => ({ id, unavailable: true })))
    expect(JSON.stringify(result)).not.toContain('secret')
    expect(JSON.stringify(result)).not.toContain('private')
    for (const { id } of charts)
      expect(await run('preview_dashboard_chart', { id })).toMatchObject({ ok: false })
    expect(metrics.queries).toHaveLength(0)
  })

  test('handles tabs, moving and swapping cards, and protects non-empty tabs from implicit deletion', async () => {
    const { run, read } = fixture()
    const { id: a } = await run('create_dashboard_chart', { ...basic, layout: left })
    const { id: first } = await run('create_dashboard_group', { name: 'First' })
    const { id: second } = await run('create_dashboard_group', { name: 'Second' })
    const { id: b } = await run('create_dashboard_chart', { ...basic, layout: right })
    expect(read().charts.map((c) => c.groupId)).toEqual([first, first])
    const initial = read()
    for (const tiles of [
      [{ id: a, layout: right }],
      [
        { id: a, layout: left },
        { id: a, layout: right },
      ],
      [{ id: uuidv7(), layout: left }],
    ]) {
      expect(await run('set_dashboard_layout', { tiles })).toMatchObject({ ok: false })
      expect(read()).toBe(initial)
    }
    expect(
      await run('set_dashboard_layout', {
        tiles: [
          { id: a, layout: right, order: 1 },
          { id: b, layout: left, order: 0 },
        ],
      }),
    ).toMatchObject({ ok: true })
    expect(read().charts.map((c) => c.layout)).toEqual([right, left])
    await run('update_dashboard_group', { id: second, name: 'Monitoring', order: -1 })
    expect((await run('list_dashboard_charts')).groups).toMatchObject([
      { id: second, name: 'Monitoring' },
      { id: first },
    ])
    await run('update_dashboard_chart', { id: a, patch: { groupId: second } })
    expect(read().charts[0]?.layout).toBeUndefined()
    expect(read().charts[0]?.order).toBe(0)
    await run('update_dashboard_chart', { id: a, patch: { layout: left } })
    expect(read().charts[0]?.layout).toEqual(left)
    expect(await run('delete_dashboard_group', { id: first })).toMatchObject({ ok: false })
    expect(await run('delete_dashboard_group', { id: first, deleteCharts: true })).toMatchObject({
      ok: true,
      removed: 1,
    })
    expect(read().charts).toMatchObject([{ id: a }])
    await run('delete_dashboard_chart', { id: a })
    await run('delete_dashboard_group', { id: second })
    expect(read()).toEqual(EMPTY_DASHBOARD)
  })

  test('never overwrites an unrecognized dashboard version when adding a chart', async () => {
    const stores = createMemorySystem()
    const saved = { version: 2, charts: [{ title: 'Future chart' }] }
    await stores.configStore.set('global', null, 'dashboard:v1', saved)
    const service = new AiAssistantService(new ModernAdmin(), {
      configStore: stores.configStore,
      aiTaskStore: stores.aiTaskStore,
      aiAssistant: {
        enabled: true,
        provider: {
          id: 'mock',
          defaultModel: 'test',
          isConfigured: () => true,
          generate: async ({ tools }) => {
            await expect(call(tools, 'create_dashboard_group', { name: 'New' })).rejects.toThrow()
            return { text: 'ok', toolCalls: [], toolResults: [] }
          },
        },
      },
    })
    const task = await stores.aiTaskStore.enqueue({ kind: 'assistant-chat', input: {} })
    const output = await service.runChatJob({
      taskId: task.id,
      messages: [],
      currentAdmin: { id: 'u', role: 'admin' },
    })
    expect(output.uiActions).toEqual([])
    expect(await stores.configStore.get('global', null, 'dashboard:v1')).toEqual(saved)
  })

  test('stages a multi-tool turn, then publishes the whole draft only after explicit approval', async () => {
    const stores = createMemorySystem()
    const admin = new ModernAdmin({ resources: [new Metrics({ name: 'metrics', rows: [] })] })
    const service = new AiAssistantService(admin, {
      configStore: stores.configStore,
      aiTaskStore: stores.aiTaskStore,
      dashboardRoles: ['editor'],
      aiAssistant: {
        enabled: true,
        provider: {
          id: 'mock',
          defaultModel: 'test',
          isConfigured: () => true,
          generate: async ({ tools, system }) => {
            if (tools.create_dashboard_chart) {
              expect(system).toContain('set_dashboard_layout')
              expect(await call(tools, 'create_dashboard_chart', basic)).toMatchObject({
                staged: true,
                requiresConfirmation: true,
              })
              await call(tools, 'create_dashboard_group', { name: 'Status' })
            } else {
              expect(system).toContain('only inspect the dashboard')
              expect(
                Object.keys(tools)
                  .filter((k) => k.includes('dashboard'))
                  .sort(),
              ).toEqual([
                'describe_dashboard_resource',
                'list_dashboard_charts',
                'preview_dashboard_chart',
              ])
              expect(await call(tools, 'list_dashboard_charts')).toMatchObject({ total: 1 })
            }
            return { text: 'ok', toolCalls: [], toolResults: [] }
          },
        },
      },
    })
    for (const role of ['editor', 'viewer']) {
      const task = await stores.aiTaskStore.enqueue({
        kind: 'assistant-chat',
        userId: 'u',
        input: {},
      })
      const result = await service.runChatJob({
        taskId: task.id,
        messages: [],
        currentAdmin: { id: 'u', role },
      })
      expect(result.uiActions).toEqual([])
      if (role === 'editor') {
        expect(result.dashboardReview).toBeTrue()
        expect(await stores.configStore.get('global', null, 'dashboard:v1')).toBeUndefined()
        const preview = await service.dashboardReview(task.id, { id: 'u', role })
        expect(preview.before).toEqual(EMPTY_DASHBOARD)
        expect(preview.after.charts[0]?.groupId).toBe(preview.after.groups[0]?.id)
        expect(preview.after.charts[0]?.title).toBe(basic.title)
        const applied = await service.dashboardReview(task.id, { id: 'u', role }, 'apply')
        expect(applied.status).toBe('applied')
        expect(
          dashboardBlobZ.parse(await stores.configStore.get('global', null, 'dashboard:v1')),
        ).toEqual(preview.after)
      } else expect(result.dashboardReview).toBeUndefined()
    }
  })
})

test('chat analytics use accessible fields and real aggregates without dashboard write access', async () => {
  const metrics = new Metrics({ name: 'metrics', rows: [] })
  const admin = new ModernAdmin({
    resources: [
      { resource: metrics, options: { properties: { secret: { isAccessible: false } } } },
      new Metrics({ name: 'excluded', rows: [] }),
    ],
  })
  const presenter = new AssistantPresenter()
  const { tools } = buildAiAssistantTools({
    admin,
    presenter,
    currentAdmin: { id: 'u', role: 'viewer' },
    excludeResourceIds: ['excluded'],
    dashboardStore: {
      load: async () => EMPTY_DASHBOARD,
      save: async () => {
        throw new Error('Unexpected dashboard write')
      },
    },
  })
  expect(tools.create_dashboard_chart).toBeUndefined()
  const query = {
    resource: 'metrics',
    dateField: 'observedAt',
    metric: 'count',
    step: 'day',
    timeRange: '7d',
  }
  for (const patch of [
    { resource: 'excluded' },
    { metric: 'sum', field: 'secret' },
    { filters: { secret: 1 } },
    { step: 'all', groupBy: 'secret' },
  ]) {
    expect(await call(tools, 'query_series', { ...query, ...patch })).toHaveProperty('error')
  }
  expect(metrics.queries).toHaveLength(0)
  expect(
    await call(tools, 'query_series', { ...query, step: 'all', groupBy: 'name' }),
  ).toMatchObject({
    rows: [{ group: 's1', value: 42 }],
    columns: ['group', 'value'],
  })
  const result = await call(tools, 'query_series', query)
  expect(result).toMatchObject({
    rows: [{ date: '2026-03-05', value: 42 }],
    columns: ['date', 'value'],
  })
  expect(result).not.toHaveProperty('sql')
  const { sourceId } = result
  expect(
    await call(tools, 'present_ui', {
      blocks: [
        { kind: 'chart', title: 'Counts', x: 'date', y: ['value'], style: 'area', sourceId },
        { kind: 'metric', title: 'Count', column: 'value', sourceId },
        { kind: 'table', title: 'Breakdown', columns: ['date', 'value'], sourceId },
      ],
    }),
  ).toMatchObject({ ok: true })
  expect(presenter.finish(uuidv7())?.blocks).toMatchObject([
    { kind: 'chart', labels: ['2026-03-05'], series: [{ label: 'value', values: [42] }] },
    { kind: 'metric', value: 42 },
    { kind: 'table', rows: [['2026-03-05', 42]] },
  ])
})

test('SQL cards accept numeric strings and keep large bigint values exact in tables', async () => {
  const presenter = new AssistantPresenter()
  const { tools } = buildAiAssistantTools({
    admin: new ModernAdmin(),
    presenter,
    rawQuery: async () => [
      { day: 'Monday', amount: '7.25', large: 9007199254740993n, nested: { a: 42 } },
    ],
  })
  const { sourceId, columns } = await call(tools, 'execute_sql', { query: 'SELECT * FROM orders' })
  expect(columns).toEqual(['day', 'amount', 'large'])
  const metric = { kind: 'metric', title: 'Amount', sourceId }
  const table = { kind: 'table', title: 'Orders', sourceId }
  for (const block of [
    { ...metric, column: 'large' },
    { ...table, columns: ['nested'] },
  ]) {
    expect(await call(tools, 'present_ui', { blocks: [block] })).toHaveProperty('error')
  }
  expect(
    await call(tools, 'present_ui', {
      blocks: [
        { ...metric, column: 'amount' },
        { ...table, columns: ['large'] },
        { kind: 'chart', title: 'By day', sourceId, style: 'bar', x: 'day', y: ['amount'] },
      ],
    }),
  ).toMatchObject({ ok: true })
  expect(presenter.finish(uuidv7())?.blocks).toMatchObject([
    { kind: 'metric', value: 7.25 },
    { kind: 'table', rows: [['9007199254740993']] },
    { kind: 'chart', series: [{ values: [7.25] }] },
  ])
})
