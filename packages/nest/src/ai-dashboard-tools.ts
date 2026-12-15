import { z } from 'zod/v4'
import {
  DASHBOARD_GRID,
  Filter,
  chartDefZ,
  chartGroupZ,
  chartLayoutZ,
  chartStep,
  dashboardLayout,
  dashboardTilesOverlap,
  isChartDateField,
  isChartFilterField,
  isChartGroupField,
  isChartMetricField,
  resolveChartRange,
  resolveGroupByLabelResource,
  timeRangePresetZ,
  usesWholeRange,
  uuidv7,
  type ChartDef,
  type DashboardBlob,
  type IDashboardStore,
  type PropertyJSON,
  type TimeSeriesSeries,
} from '@modern-admin/core'
import type { BuildAiAssistantToolsOptions } from './ai-assistant-tools.js'
import type { LlmTool } from './llm-provider.js'

type DashboardOptions = Pick<
  BuildAiAssistantToolsOptions,
  'admin' | 'currentAdmin' | 'dashboardWritable' | 'uiActions' | 'presenter'
> & { dashboardStore: IDashboardStore & { readonly staged?: boolean }; resourceIds: Set<string> }

// Apply defaults only to the assembled chart. Zod also applies defaults inside
// partial objects, which would otherwise overwrite omitted fields on edits.
const fields = chartDefZ.shape
const chartInputZ = z.strictObject({
  title: fields.title.removeDefault().min(1),
  resource: fields.resource,
  visualisation: fields.visualisation.describe(
    'kpi = total, stat = latest bucket with trend, gauge = period value, barGauge = grouped values, line/area/bar = trends, statusHistory = sampled states, stateTimeline = state durations, heatmap = intensity by time and group',
  ),
  dateField: fields.dateField.describe('Exact date property from describe_dashboard_resource'),
  step: fields.step.describe(
    'Use all for kpi, gauge and barGauge only. Wide windows automatically use coarser buckets.',
  ),
  metric: fields.metric.describe(
    'avg on booleans for availability, last for current readings, rate for change per second',
  ),
  field: fields.field.describe('Numeric or boolean field required except for count'),
  groupBy: fields.groupBy.describe(
    'Breakdown for line, area, bar, history, timeline, heatmap or barGauge',
  ),
  groupByLabelResource: fields.groupByLabelResource.describe(
    'Referenced resource for group labels. Inferred from FK metadata when possible.',
  ),
  topN: fields.topN.removeDefault().optional(),
  filters: fields.filters
    .removeDefault()
    .optional()
    .describe('Property to criterion map, e.g. {"status":{"operator":"eq","value":"paid"}}'),
  quickFilters: fields.quickFilters
    .removeDefault()
    .optional()
    .describe('Paths to expose as editable filters, even without initial values'),
  timeRange: z
    .union([timeRangePresetZ.exclude(['custom']), fields.timeRange])
    .optional()
    .describe(
      'Preset (default 30d) or {preset:"custom",from:"YYYY-MM-DD",to:"YYYY-MM-DD"} inclusive UTC',
    ),
  comparePrevious: fields.comparePrevious
    .removeDefault()
    .optional()
    .describe('Overlay on ungrouped line, area or bar. KPI always compares.'),
  refreshSeconds: fields.refreshSeconds,
  missingValues: fields.missingValues,
  transform: fields.transform.removeDefault().optional(),
  format: fields.format.describe('Percent uses fractions. Duration uses seconds.'),
  scale: fields.scale.describe(
    'Gauge bounds after transforms. Omit for automatic bar gauge scale.',
  ),
  thresholds: fields.thresholds.describe(
    'Increasing lower bounds after transforms, before formatting',
  ),
  series: fields.series.describe(
    'Colors by raw series key, e.g. {"__total__":{"color":"#0077cc"}}. Use preview_dashboard_chart for grouped keys.',
  ),
  groupId: fields.groupId.describe('Existing tab id, defaults to the first tab'),
  order: fields.order.removeDefault().optional(),
  width: fields.width.removeDefault().optional().describe('Width for automatic layout only'),
  layout: fields.layout.describe('Zero-based x,y and size w,h in a 12-column grid. x+w <= 12.'),
})
const patchZ = chartInputZ.partial().extend({
  field: fields.field.nullable(),
  groupBy: fields.groupBy.nullable(),
  groupByLabelResource: fields.groupByLabelResource.nullable(),
  refreshSeconds: fields.refreshSeconds.nullable(),
  missingValues: fields.missingValues.nullable(),
  format: fields.format.nullable(),
  scale: fields.scale.nullable(),
  thresholds: fields.thresholds.nullable(),
  series: fields.series.nullable(),
  groupId: fields.groupId.nullable(),
  layout: fields.layout.nullable(),
})
const idZ = z.strictObject({ id: z.uuid() })
const failure = (error: string) => ({ ok: false, error, citations: [] })
const byOrder = (
  a: { order: number; createdAt: string },
  b: { order: number; createdAt: string },
) => a.order - b.order || a.createdAt.localeCompare(b.createdAt)

const supportsComparison = (chart: ChartDef) =>
  !chart.groupBy && ['line', 'area', 'bar'].includes(chart.visualisation)

function placementConflict(blob: DashboardBlob, changed: Set<string>) {
  for (const chart of blob.charts) {
    if (!changed.has(chart.id) || !chart.layout) continue
    const conflict = blob.charts.find(
      (other) =>
        other.id !== chart.id &&
        other.layout &&
        (other.groupId ?? blob.groups[0]?.id) === (chart.groupId ?? blob.groups[0]?.id) &&
        dashboardTilesOverlap(chart.layout!, other.layout),
    )
    if (conflict)
      return failure(
        `Layout of ${chart.id} overlaps ${conflict.id}. Use set_dashboard_layout to move both together.`,
      )
  }
}

function validateFields(
  chart: Pick<
    ChartDef,
    'dateField' | 'field' | 'groupBy' | 'visualisation' | 'filters' | 'quickFilters' | 'timeRange'
  >,
  properties: PropertyJSON[],
) {
  const valid = (path: string, predicate: (p: PropertyJSON) => boolean) =>
    properties.some((p) => p.path === path && predicate(p))
  if (!valid(chart.dateField, isChartDateField))
    return `Invalid dateField. Choose from: ${properties
      .filter(isChartDateField)
      .map((p) => p.path)
      .join(', ')}`
  if (chart.field && !valid(chart.field, isChartMetricField)) return 'Invalid metric field'
  if (chart.groupBy && (!valid(chart.groupBy, isChartGroupField) || chart.visualisation === 'kpi'))
    return 'Invalid breakdown for this resource or chart type'
  for (const path of Object.keys(chart.filters)) {
    if (!valid(path, (p) => isChartFilterField(p) || p.isId)) return `Invalid filter: ${path}`
  }
  for (const path of chart.quickFilters) {
    if (!valid(path, isChartFilterField)) return `Invalid quick filter: ${path}`
  }
  if (chart.timeRange.preset === 'custom' && chart.timeRange.from > chart.timeRange.to)
    return 'The start date must not follow the end date'
}

export function buildDashboardTools({
  presenter,
  admin,
  currentAdmin,
  dashboardStore,
  dashboardWritable,
  uiActions,
  resourceIds,
}: DashboardOptions): Record<string, LlmTool> {
  const tools: Record<string, LlmTool> = {}
  // A model can issue several calls in one step. Serialize read-modify-write
  // cycles within this tool set so concurrent calls cannot erase each other.
  let pending = Promise.resolve()
  function register<S extends z.ZodType>(
    name: string,
    description: string,
    inputSchema: S,
    run: (input: z.infer<S>) => Promise<unknown>,
  ) {
    tools[name] = {
      description,
      inputSchema,
      execute: (raw: unknown = {}) => {
        const parsed = inputSchema.safeParse(raw)
        if (!parsed.success) return Promise.resolve(failure(parsed.error.message))
        const result = pending.then(() => run(parsed.data))
        pending = result.then(
          () => {},
          () => {},
        )
        return result
      },
    }
  }

  async function load() {
    const blob = await dashboardStore.load('')
    return { ...blob, groups: [...blob.groups].sort(byOrder) }
  }
  function visibleLabelResource(id?: string) {
    return id && resourceIds.has(id) ? id : undefined
  }
  function visibleChart(chart: ChartDef) {
    return { ...chart, groupByLabelResource: visibleLabelResource(chart.groupByLabelResource) }
  }
  async function save(blob: DashboardBlob, result: Record<string, unknown>) {
    await dashboardStore.save('', blob)
    if (dashboardStore.staged)
      return { ok: true, ...result, staged: true, requiresConfirmation: true, citations: [] }
    uiActions?.push({ kind: 'refresh', target: 'dashboard' })
    return { ok: true, ...result, citations: [] }
  }
  async function source(id: string) {
    if (!resourceIds.has(id) || !(await admin.canAccess(id, 'list', currentAdmin))) return
    const resource = admin.findResource(id)
    if (!resource.supportsTimeSeries()) return
    const accessible = await admin.accessiblePropertyPaths(resource, currentAdmin)
    const properties = resource
      .decorate()
      .toJSON()
      .properties.filter((p) => accessible.has(p.path))
    const stored = properties.filter((p) => resource.property(p.path)?.isStored() && !p.isArray)
    return { resource, properties, stored }
  }

  register(
    'describe_dashboard_resource',
    'Omit resource to list chart sources and date fields. Pass a resource id for available fields, types, enum values, grouping and filters.',
    z.strictObject({ resource: z.string().optional() }),
    async ({ resource }) => {
      if (!resource) {
        const resources = []
        for (const id of resourceIds) {
          const info = await source(id)
          const dateFields = info?.stored.filter(isChartDateField).map((p) => p.path)
          if (dateFields?.length) resources.push({ resource: id, dateFields })
        }
        return { resources, citations: [] }
      }
      const info = await source(resource)
      if (!info) return failure('Unavailable chart resource')
      return {
        resource,
        fields: info.stored.map((p) => ({
          path: p.path,
          type: p.type,
          dateField: isChartDateField(p),
          metric: isChartMetricField(p),
          groupBy: isChartGroupField(p),
          filter: p.isId || isChartFilterField(p),
          quickFilter: isChartFilterField(p),
          values: p.availableValues ?? undefined,
          reference: visibleLabelResource(resolveGroupByLabelResource(p.path, info.properties)),
        })),
        citations: [],
      }
    },
  )

  register(
    'list_dashboard_charts',
    'Inspect shared tabs and complete chart settings before making changes. effectiveLayout includes automatic placement and is read-only.',
    z.object({}),
    async () => {
      const { groups, charts } = await load()
      const buckets = new Map<string | undefined, ChartDef[]>()
      const sources = new Map<string, PropertyJSON[]>()
      for (const chart of charts) {
        if (!sources.has(chart.resource)) {
          sources.set(chart.resource, (await source(chart.resource))?.stored ?? [])
        }
        const id = chart.groupId ?? groups[0]?.id
        const bucket = buckets.get(id) ?? []
        bucket.push(chart)
        buckets.set(id, bucket)
      }
      const positions = new Map(
        [...buckets.values()]
          .flatMap((bucket) => dashboardLayout(bucket.sort(byOrder)))
          .map(({ id, ...layout }) => [id, layout]),
      )
      return {
        groups,
        grid: DASHBOARD_GRID,
        charts: charts.map((chart) => {
          const effectiveLayout = positions.get(chart.id)
          // Keep the grid legible without forwarding inaccessible properties,
          // filter values or series keys to the model.
          if (validateFields(chart, sources.get(chart.resource)!)) {
            const { id, title, groupId, order, visualisation } = chart
            return { id, title, groupId, order, visualisation, effectiveLayout, unavailable: true }
          }
          return {
            ...visibleChart(chart),
            effectiveLayout,
            effectiveStep: chartStep(chart.step, resolveChartRange(chart.timeRange)),
          }
        }),
        total: charts.length,
        citations: [],
      }
    },
  )

  register(
    'preview_dashboard_chart',
    'Check saved chart data and stable keys for series colors. Returns raw aggregates before display transforms, up to three latest points per series.',
    idZ,
    async ({ id }) => {
      const chart = (await load()).charts.find((c) => c.id === id)
      if (!chart) return failure('Chart not found')
      const info = await source(chart.resource)
      if (!info) return failure('Unavailable chart resource')
      const error = validateFields(chart, info.stored)
      if (error) return failure(error)
      const range = resolveChartRange(chart.timeRange)
      const step = chartStep(chart.step, range)
      const { dateField, metric, field, groupBy, topN } = chart
      const filter = new Filter(chart.filters, info.resource)
      const result = await admin.analytics.query(
        info.resource,
        filter,
        {
          dateField,
          metric,
          field,
          groupBy,
          topN,
          step,
          comparePrevious:
            chart.visualisation === 'kpi' || (chart.comparePrevious && supportsComparison(chart)),
          from: new Date(range.from),
          to: new Date(range.to.includes('T') ? range.to : range.to + 'T23:59:59.999Z'),
        },
        currentAdmin,
      )
      const sample = ({ key, points }: TimeSeriesSeries) => ({
        key,
        count: points.length,
        latest: points.slice(-3),
      })
      return {
        range,
        step,
        truncated: result.truncated,
        series: result.series.map(sample),
        previous: result.previous?.map(sample),
        citations: [],
      }
    },
  )

  if (presenter)
    register(
      'query_series',
      'Read analytics for present_ui without editing the dashboard. Use describe_dashboard_resource first. Returns date and value columns. For a category breakdown set step=all and groupBy to obtain group and value.',
      chartInputZ
        .pick({
          resource: true,
          dateField: true,
          metric: true,
          field: true,
          filters: true,
          timeRange: true,
          topN: true,
        })
        .extend({
          step: fields.step.describe('Time bucket, or all for the total or a category breakdown.'),
          groupBy: fields.groupBy.describe('Category field. Requires step=all.'),
        }),
      async (input) => {
        const { resource, dateField, metric, field, groupBy, topN, filters = {} } = input
        const info = await source(resource)
        if (!info) return failure('Unavailable chart resource')
        if (metric !== 'count' && !field) return failure('This metric requires a field')
        if (groupBy && input.step !== 'all') return failure('Use step=all for a group breakdown')
        const preset = input.timeRange ?? '30d'
        const timeRange = typeof preset === 'string' ? { preset } : preset
        const error = validateFields(
          { ...input, timeRange, visualisation: 'bar', quickFilters: [], filters },
          info.stored,
        )
        if (error) return failure(error)
        const range = resolveChartRange(timeRange)
        const step = chartStep(input.step, range)
        const result = await admin.analytics.query(
          info.resource,
          new Filter(filters, info.resource),
          {
            dateField,
            metric,
            field,
            step,
            groupBy,
            topN,
            from: new Date(range.from),
            to: new Date(range.to.includes('T') ? range.to : range.to + 'T23:59:59.999Z'),
          },
          currentAdmin,
        )
        const all = result.series.flatMap((s) =>
          s.points.map((p) =>
            groupBy ? { group: s.key, value: p.value } : { date: p.date, value: p.value },
          ),
        )
        const rows = all.slice(-120)
        const truncated = !!result.truncated || rows.length < all.length
        return {
          ...presenter.source(resource, rows, truncated),
          rows,
          range,
          step,
          truncated,
          citations: [],
        }
      },
    )

  if (!dashboardWritable) return tools

  async function writeChart(input: z.infer<typeof patchZ>, id?: string) {
    const blob = await load()
    const previous = blob.charts.find((c) => c.id === id)
    if (id && !previous) return failure('Chart not found')
    const now = new Date().toISOString()
    const patch = Object.fromEntries(Object.entries(input).map(([k, v]) => [k, v ?? undefined]))
    const moved = previous && 'groupId' in input && input.groupId !== previous.groupId
    const range = input.timeRange ?? previous?.timeRange ?? '30d'
    const parsed = chartDefZ.safeParse({
      ...(previous ?? { groupId: blob.groups[0]?.id }),
      ...(moved ? { layout: undefined, order: 0 } : {}),
      ...patch,
      id: previous?.id ?? uuidv7(),
      createdAt: previous?.createdAt ?? now,
      updatedAt: now,
      timeRange: typeof range === 'string' ? { preset: range } : range,
    })
    if (!parsed.success) return failure(parsed.error.message)
    const chart = parsed.data
    if (chart.groupId && !blob.groups.some((g) => g.id === chart.groupId))
      return failure('Unknown groupId')
    const info = await source(chart.resource)
    if (!info) return failure('Unavailable chart resource. Use describe_dashboard_resource.')
    if (chart.metric === 'count') delete chart.field
    const error = validateFields(chart, info.stored)
    if (error) return failure(error)
    const regrouped = previous?.groupBy !== chart.groupBy || previous?.resource !== chart.resource
    if (regrouped && input.groupByLabelResource === undefined) {
      chart.groupByLabelResource = visibleLabelResource(
        resolveGroupByLabelResource(chart.groupBy ?? '', info.properties),
      )
    }
    if (chart.groupByLabelResource && !chart.groupBy)
      return failure('Label resolution requires groupBy')
    if (
      input.groupByLabelResource &&
      (!resourceIds.has(input.groupByLabelResource) ||
        !(await admin.canAccess(input.groupByLabelResource, 'list', currentAdmin)))
    )
      return failure('Unavailable label resource')
    if (!supportsComparison(chart) && chart.visualisation !== 'kpi') {
      if (input.comparePrevious)
        return failure('Comparison requires an ungrouped line, area or bar chart')
      chart.comparePrevious = false
    }
    if (usesWholeRange(chart.visualisation)) delete chart.missingValues
    if (chart.visualisation !== 'gauge' && chart.visualisation !== 'barGauge') delete chart.scale
    const charts = previous
      ? blob.charts.map((c) => (c.id === id ? chart : c))
      : [...blob.charts, chart]
    const next = { ...blob, charts }
    if (input.layout) {
      const conflict = placementConflict(next, new Set([chart.id]))
      if (conflict) return conflict
    }
    return save(next, { id: chart.id, title: chart.title, chart: visibleChart(chart) })
  }

  register(
    'create_dashboard_chart',
    'Add a chart to the dashboard. Check describe_dashboard_resource before selecting fields.',
    chartInputZ,
    (input) => writeChart(input),
  )
  register(
    'update_dashboard_chart',
    'Patch a saved chart by id. Omit fields to keep them. Objects and arrays replace the previous value. Use null to clear optional settings, {} to clear filters and [] to clear lists. Changing tabs resets layout and order unless supplied.',
    idZ.extend({ patch: patchZ }),
    ({ id, patch }) => writeChart(patch, id),
  )
  register(
    'delete_dashboard_chart',
    'Remove a chart from the shared dashboard only when requested.',
    idZ,
    async ({ id }) => {
      const blob = await load()
      const chart = blob.charts.find((c) => c.id === id)
      if (!chart) return failure('Chart not found')
      return save(
        { ...blob, charts: blob.charts.filter((c) => c.id !== id) },
        { id, title: chart.title },
      )
    },
  )

  register(
    'set_dashboard_layout',
    'Place, swap or resize multiple cards in one save. Supply non-overlapping rectangles by chart id in each tab. Use null for automatic flow. Coordinates and sizes are in grid units.',
    z.strictObject({
      tiles: z
        .array(idZ.extend({ layout: chartLayoutZ.nullable(), order: z.int().optional() }))
        .min(1),
    }),
    async ({ tiles }) => {
      const blob = await load()
      const positions = new Map(tiles.map((tile) => [tile.id, tile]))
      if (positions.size !== tiles.length) return failure('Duplicate chart id')
      if (tiles.some((t) => !blob.charts.some((c) => c.id === t.id)))
        return failure('Chart not found')
      const now = new Date().toISOString()
      const charts = blob.charts.map((c) => {
        const tile = positions.get(c.id)
        return tile
          ? { ...c, layout: tile.layout ?? undefined, order: tile.order ?? c.order, updatedAt: now }
          : c
      })
      const next = { ...blob, charts }
      return placementConflict(next, new Set(positions.keys())) ?? save(next, { tiles })
    },
  )

  const groupNameZ = z.string().trim().min(1).max(120)
  register(
    'create_dashboard_group',
    'Add a dashboard tab. The first tab takes existing ungrouped charts. Lower order comes first.',
    z.strictObject({ name: groupNameZ, order: z.int().optional() }),
    async ({ name, order }) => {
      const blob = await load()
      const now = new Date().toISOString()
      const group = chartGroupZ.parse({
        id: uuidv7(),
        name,
        order: order ?? (blob.groups.at(-1)?.order ?? -1) + 1,
        createdAt: now,
        updatedAt: now,
      })
      const charts = blob.groups.length
        ? blob.charts
        : blob.charts.map((c) => (c.groupId ? c : { ...c, groupId: group.id, updatedAt: now }))
      return save({ ...blob, charts, groups: [...blob.groups, group] }, group)
    },
  )
  register(
    'update_dashboard_group',
    'Rename or reorder a tab by id. Lower order comes first.',
    idZ.extend({ name: groupNameZ.optional(), order: z.int().optional() }),
    async ({ id, ...patch }) => {
      const blob = await load()
      const group = blob.groups.find((g) => g.id === id)
      if (!group) return failure('Group not found')
      const updated = { ...group, ...patch, updatedAt: new Date().toISOString() }
      return save({ ...blob, groups: blob.groups.map((g) => (g.id === id ? updated : g)) }, updated)
    },
  )
  register(
    'delete_dashboard_group',
    'Remove a tab. Move its charts first, or set deleteCharts=true only when the user explicitly requests deleting the charts too.',
    idZ.extend({ deleteCharts: z.boolean().optional() }),
    async ({ id, deleteCharts }) => {
      const blob = await load()
      if (!blob.groups.some((g) => g.id === id)) return failure('Group not found')
      const charts = blob.charts.filter((c) => (c.groupId ?? blob.groups[0]?.id) !== id)
      const removed = blob.charts.length - charts.length
      if (removed && !deleteCharts)
        return failure(
          `Group contains ${removed} chart(s). Move them first or explicitly request cascading deletion.`,
        )
      return save(
        { ...blob, charts, groups: blob.groups.filter((g) => g.id !== id) },
        { id, removed },
      )
    },
  )
  return tools
}
