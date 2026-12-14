// Dashboard / chart-builder schemas and storage port.
//
// Source of truth for the on-disk shape of saved dashboards. Both the
// frontend (localStorage default) and any future server-side store
// implement the same `IDashboardStore` interface, so the UI is agnostic
// to where the data actually lives.

import { z } from 'zod'
import { filterMapZ } from '../filter/filter.js'

export const chartVisualisationZ = z.enum([
  'kpi',
  'line',
  'area',
  'bar',
  'stat',
  'gauge',
  'barGauge',
  'statusHistory',
  'stateTimeline',
  'heatmap',
])
export type ChartVisualisation = z.infer<typeof chartVisualisationZ>

export const aggregationOpZ = z.enum([
  'count',
  'sum',
  'avg',
  'min',
  'max',
  'first',
  'last',
  'delta',
  'rate',
  'p95',
  'p99',
])
export type AggregationOpName = z.infer<typeof aggregationOpZ>

// `'all'` collapses the whole window into one bucket for a KPI or gauge.
export const aggregationStepZ = z.enum([
  'second',
  'minute',
  '5m',
  '15m',
  'hour',
  'day',
  'week',
  'month',
  'year',
  'all',
])
export type AggregationStep = z.infer<typeof aggregationStepZ>

export const rollingRanges = {
  '1m': 60,
  '15m': 900,
  '1h': 3600,
  '6h': 21600,
  '24h': 86400,
} as const
export const timeRangePresetZ = z.enum([
  '1m',
  '15m',
  '1h',
  '6h',
  '24h',
  '7d',
  '30d',
  '90d',
  '1y',
  'all',
  'custom',
])
export type TimeRangePreset = z.infer<typeof timeRangePresetZ>

export function usesWholeRange(kind: ChartVisualisation): boolean {
  return kind === 'kpi' || kind === 'gauge' || kind === 'barGauge'
}

export const DASHBOARD_GRID = {
  columns: 12,
  minWidth: 3,
  minHeight: 4,
  maxHeight: 32,
  maxY: 10000,
} as const
export const chartLayoutZ = z
  .object({
    x: z.int().min(0).lt(DASHBOARD_GRID.columns),
    y: z.int().min(0).max(DASHBOARD_GRID.maxY),
    w: z.int().min(DASHBOARD_GRID.minWidth).max(DASHBOARD_GRID.columns),
    h: z.int().min(DASHBOARD_GRID.minHeight).max(DASHBOARD_GRID.maxHeight),
  })
  .refine((rect) => rect.x + rect.w <= DASHBOARD_GRID.columns)
export type ChartLayout = z.infer<typeof chartLayoutZ>

export const gaugeScaleZ = z
  .object({ min: z.number(), max: z.number() })
  .refine((scale) => scale.max > scale.min)

/** Legacy width hint for charts without a saved grid position. */
export const chartWidthZ = z.enum(['half', 'full'])
export type ChartWidth = z.infer<typeof chartWidthZ>

/**
 * Time range stored on a chart. Presets resolve to concrete from/to at
 * render time so cards always reflect "now" without re-saving.
 */
export const timeRangeZ = z.discriminatedUnion('preset', [
  z.object({ preset: timeRangePresetZ.exclude(['custom']) }),
  z.object({
    preset: z.literal('custom'),
    from: z.iso.date(),
    to: z.iso.date(),
  }),
])
export type TimeRange = z.infer<typeof timeRangeZ>

/**
 * One step of the presentation-only value pipeline applied client-side
 * before charting (so axis, tooltip and KPI values agree), e.g.
 * `{ op: 'divide', value: 100 }` to show cents as dollars.
 */
export const chartTransformStepZ = z.object({
  op: z.enum(['divide', 'multiply', 'add', 'subtract']),
  value: z.number().finite(),
})
export type ChartTransformStep = z.infer<typeof chartTransformStepZ>

/**
 * Display formatting applied at render time via `Intl.NumberFormat`.
 * Note: `percent` follows Intl semantics (0.42 → "42%"). `compact`
 * abbreviates large values (12.5k / 1.2M).
 */
export const chartFormatZ = z.object({
  style: z.enum(['number', 'currency', 'percent', 'duration']).default('number'),
  /** ISO 4217 code; render layer falls back to 'USD' when absent. */
  currency: z.string().length(3).optional(),
  decimals: z.number().int().min(0).max(6).optional(),
  prefix: z.string().max(8).optional(),
  suffix: z.string().max(8).optional(),
  compact: z.boolean().optional(),
})
export type ChartFormat = z.infer<typeof chartFormatZ>

/**
 * Per-series style overrides, keyed by the stable series key
 * (`__total__`, a groupBy value, `__other__`, …) — never by display label.
 * Absent series fall back to the palette color for their index.
 */
export const seriesStyleZ = z.object({
  color: z
    .string()
    .regex(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/)
    .optional(),
})
export type SeriesStyle = z.infer<typeof seriesStyleZ>

export const refreshSecondsZ = z.union([
  z.literal(0),
  z.literal(5),
  z.literal(15),
  z.literal(30),
  z.literal(60),
])
export const missingValuesZ = z.enum(['gap', 'zero', 'previous'])
const colorZ = z.string().regex(/^#[0-9a-f]{6}$/i)
export const chartThresholdsZ = z
  .object({
    base: colorZ,
    steps: z
      .array(z.object({ from: z.number(), color: colorZ }))
      .min(1)
      .max(8),
  })
  .refine(({ steps }) => steps.every((step, i) => i === 0 || steps[i - 1]!.from < step.from))
export type ChartThresholds = z.infer<typeof chartThresholdsZ>

export const chartDefZ = z
  .object({
    id: z.uuid(),
    title: z.string().max(120).default(''),
    resource: z.string().min(1),
    visualisation: chartVisualisationZ,
    /** Property path of the date/datetime column used for X-axis bucketing. */
    dateField: z.string().min(1),
    /** Time bucket granularity. KPI and gauge charts always use `'all'`. */
    step: aggregationStepZ,
    metric: aggregationOpZ,
    /** Required for non-count metrics. */
    field: z.string().min(1).optional(),
    /** Optional secondary breakdown — produces one series per distinct value. */
    groupBy: z.string().min(1).optional(),
    /** Maximum series count for `groupBy`-charts; rest collapses to "other". */
    topN: z.number().int().min(1).max(50).default(10),
    /**
     * When `groupBy` produces FK ids (reference property), the analytics
     * endpoint resolves them to human-readable titles via `findMany` on this
     * resource id. Auto-set by the chart builder when it detects a reference
     * property in the `groupBy` selector.
     */
    groupByLabelResource: z.string().min(1).optional(),
    layout: chartLayoutZ.optional(),
    refreshSeconds: refreshSecondsZ.optional(),
    missingValues: missingValuesZ.optional(),
    /** Ordered lower bounds in transformed units, before number formatting. */
    thresholds: chartThresholdsZ.optional(),
    /** Bounds in display units, after applying the value transform. */
    scale: gaugeScaleZ.optional(),
    width: chartWidthZ.default('half'),
    filters: filterMapZ.default({}),
    /**
     * Property paths exposed as "quick filters" above the chart on the
     * dashboard tile. Their values are taken from `filters` but the widget
     * lets the user tweak them inline and apply via a dedicated Apply button.
     */
    quickFilters: z.array(z.string()).default([]),
    timeRange: timeRangeZ,
    /** Per-series style overrides keyed by stable series key. */
    series: z.record(z.string(), seriesStyleZ).optional(),
    /** Presentation-only value pipeline, applied in order before charting. */
    transform: z.array(chartTransformStepZ).max(8).default([]),
    /** Display number format for axis / tooltip / KPI values. */
    format: chartFormatZ.optional(),
    /**
     * Overlay the equal-length preceding window as a dashed series and show
     * the period-over-period delta next to the title. Only honoured for
     * charts without `groupBy` (top-N keys are not stable across windows).
     */
    comparePrevious: z.boolean().default(false),
    /**
     * Optional group membership. `undefined` means the chart is not assigned
     * to any group yet — when at least one group exists, ungrouped charts
     * are bucketed into the first group (by `order`) at display time.
     */
    groupId: z.uuid().optional(),
    /** Sort key within a group; lower numbers come first. Defaults to 0. */
    order: z.number().int().default(0),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  })
  .refine((c) => c.metric === 'count' || !!c.field, {
    message: 'field is required when metric is not count',
    path: ['field'],
  })
  .refine((c) => usesWholeRange(c.visualisation) === (c.step === 'all'), {
    message: "Only KPI and gauge charts must use step 'all'",
    path: ['step'],
  })
  .refine((c) => !c.groupBy || (c.visualisation !== 'stat' && c.visualisation !== 'gauge'), {
    message: 'Single-value panels do not support a breakdown',
    path: ['groupBy'],
  })

export type ChartDef = z.infer<typeof chartDefZ>
export type ChartDefInput = z.input<typeof chartDefZ>

/**
 * Group of charts on the dashboard. Groups are rendered as tabs above the
 * charts grid. When the user creates the very first group, all existing
 * (ungrouped) charts are auto-assigned to it.
 */
export const chartGroupZ = z.object({
  id: z.uuid(),
  name: z.string().min(1).max(120),
  /** Sort key for the tab strip; lower numbers come first. */
  order: z.number().int().default(0),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
})
export type ChartGroup = z.infer<typeof chartGroupZ>
export type ChartGroupInput = z.input<typeof chartGroupZ>

export const dashboardBlobZ = z.object({
  version: z.literal(1),
  charts: z.array(chartDefZ),
  /** Optional — legacy blobs without `groups` parse cleanly via `.default([])`. */
  groups: z.array(chartGroupZ).default([]),
})
export type DashboardBlob = z.infer<typeof dashboardBlobZ>

export const EMPTY_DASHBOARD: DashboardBlob = { version: 1, charts: [], groups: [] }

/**
 * Per-user dashboard storage port. Default implementation in
 * `@modern-admin/react` is browser-localStorage; a server-side store
 * implementing this same shape can be plugged in later without UI changes.
 */
export interface IDashboardStore {
  load(userId: string): Promise<DashboardBlob> | DashboardBlob

  save(userId: string, blob: DashboardBlob): Promise<void> | void
}
