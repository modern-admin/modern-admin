import * as React from 'react'
import {
  BarChart2,
  LineChart,
  AreaChart,
  Activity,
  Gauge,
  TrendingUp,
  ChartBar,
  ChartGantt,
  Rows3,
  Grid3X3,
  Plus,
  X,
} from 'lucide-react'
import {
  Button,
  CHART_COLOR_PRESETS,
  ColorSwatchPicker,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  InfoTooltip,
  Input,
  Label,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  ToggleGroup,
  ToggleGroupItem,
} from '@modern-admin/ui'
import {
  chartDefZ,
  aggregationOpZ,
  aggregationStepZ,
  timeRangePresetZ,
  missingValuesZ,
  refreshSecondsZ,
  type ChartThresholds,
  type AggregationStep,
  usesWholeRange,
  uuidv7,
  type AggregationOpName,
  type ChartDef,
  type ChartDefInput,
  type ChartFormat,
  type ChartTransformStep,
  type ChartVisualisation,
  type FilterCriterion,
  type FilterMap,
  type TimeRange,
  type TimeRangePreset,
} from '@modern-admin/core'
import {
  availabilityColors,
  historyColors,
  defaultMissing,
  isHistory,
  preferredStep,
} from '../dashboard/monitoring.js'
import { chartStep } from '../dashboard/time-series.js'
import { resolveRange } from '../use-dashboard-charts.js'
import { applyTransform, makeValueFormatter } from '../dashboard/value-format.js'
import { useI18n } from '../i18n.js'
import { useResources } from '../hooks.js'
import type { PropertyJSON } from '../types.js'
import { PropertyFilterInput } from './property-filter-input.js'

export interface ChartBuilderDialogProps {
  /** Pre-populate for editing an existing chart. */
  initial?: ChartDef
  onSave(input: ChartDefInput): void
  onClose(): void
}

const VIS_OPTIONS: { value: ChartVisualisation; icon: React.ReactElement; labelKey: string }[] = [
  { value: 'kpi', icon: <Activity className="size-4" />, labelKey: 'dashboard:visKpi' },
  { value: 'line', icon: <LineChart className="size-4" />, labelKey: 'dashboard:visLine' },
  { value: 'area', icon: <AreaChart className="size-4" />, labelKey: 'dashboard:visArea' },
  { value: 'bar', icon: <BarChart2 className="size-4" />, labelKey: 'dashboard:visBar' },
  { value: 'stat', icon: <TrendingUp className="size-4" />, labelKey: 'dashboard:visStat' },
  { value: 'gauge', icon: <Gauge className="size-4" />, labelKey: 'dashboard:visGauge' },
  {
    value: 'statusHistory',
    icon: <Rows3 className="size-4" />,
    labelKey: 'dashboard:visStatusHistory',
  },
  {
    value: 'stateTimeline',
    icon: <ChartGantt className="size-4" />,
    labelKey: 'dashboard:visStateTimeline',
  },
  { value: 'heatmap', icon: <Grid3X3 className="size-4" />, labelKey: 'dashboard:visHeatmap' },
  { value: 'barGauge', icon: <ChartBar className="size-4" />, labelKey: 'dashboard:visBarGauge' },
]

const NONE = '__none__'
const METRICS = aggregationOpZ.options
const STEPS = aggregationStepZ.exclude(['all']).options
const TRANSFORM_OPS: ChartTransformStep['op'][] = ['divide', 'multiply', 'add', 'subtract']
const FORMAT_STYLES: NonNullable<ChartFormat['style']>[] = [
  'number',
  'currency',
  'percent',
  'duration',
]
// `custom` is intentionally excluded from the builder — the builder sets a
// default interval; ad-hoc custom ranges are picked on the widget toolbar.
const PRESETS = timeRangePresetZ.exclude(['custom']).options

/** Date-ish heuristic for the dateField selector when adapter metadata is sparse. */
function isDateProperty(p: { type?: string; path: string }): boolean {
  if (p.type === 'date' || p.type === 'datetime') return true
  const lower = p.path.toLowerCase()
  return lower.endsWith('at') || lower.endsWith('_at') || lower.endsWith('date')
}

/**
 * Properties that make sense as a `groupBy` axis: anything that resolves to
 * a discrete column value the adapter can group on. Virtual relation columns
 * (`type: 'reference'` with `isArray: false` and no FK suffix) carry full
 * record objects in their values and would serialise to `[object Object]` —
 * exclude them so the user picks the underlying FK column instead.
 */
function isGroupable(p: { path: string; type?: string; isArray?: boolean }): boolean {
  if (isDateProperty(p)) return false
  if (p.type === 'reference' && !p.isArray) {
    // Allow scalar FK columns (named `*Id`/`*_id` with type 'reference' set
    // via adapter override) — they group cleanly to id strings. Reject virtual
    // relation fields whose values are objects.
    const path = p.path
    return path.endsWith('Id') || path.endsWith('_id')
  }
  if (p.type === 'json' || p.type === 'mixed') return false
  if (p.type === 'richtext' || p.type === 'markdown' || p.type === 'textarea') return false
  if (p.type === 'previewMedia' || p.type === 'file') return false
  return true
}

export function ChartBuilderDialog({
  initial,
  onSave,
  onClose,
}: ChartBuilderDialogProps): React.ReactElement {
  const { t, locale } = useI18n()
  const resources = useResources()

  const [title, setTitle] = React.useState(initial?.title ?? '')
  const [visualisation, setVisualisation] = React.useState<ChartVisualisation>(
    initial?.visualisation ?? 'area',
  )
  const [resourceId, setResourceId] = React.useState(initial?.resource ?? resources[0]?.id ?? '')
  const [dateField, setDateField] = React.useState(initial?.dateField ?? '')
  const [metric, setMetric] = React.useState<AggregationOpName>(initial?.metric ?? 'count')
  const [field, setField] = React.useState(initial?.field ?? '')
  const [groupBy, setGroupBy] = React.useState(initial?.groupBy ?? '')
  const [groupByLabelResource, setGroupByLabelResource] = React.useState(
    initial?.groupByLabelResource ?? '',
  )
  const [topN, setTopN] = React.useState(initial?.topN ?? 10)
  // Keep a custom widget window when editing its presentation.
  const [timeRange, setTimeRange] = React.useState<TimeRange>(
    initial?.timeRange ?? { preset: '30d' },
  )
  const [step, setStep] = React.useState<AggregationStep>(
    initial && initial.step !== 'all' ? initial.step : preferredStep(timeRange.preset),
  )
  const [refresh, setRefresh] = React.useState<NonNullable<ChartDef['refreshSeconds']>>(
    initial?.refreshSeconds ?? 0,
  )
  const [missing, setMissing] = React.useState<NonNullable<ChartDef['missingValues']>>(
    initial?.missingValues ?? (initial ? defaultMissing(initial) : 'gap'),
  )
  const [thresholds, setThresholds] = React.useState<ChartThresholds | undefined>(
    initial?.thresholds,
  )
  const status = visualisation === 'stateTimeline' || visualisation === 'statusHistory'
  const colors = thresholds ?? (status ? historyColors : undefined)
  const range = resolveRange(timeRange)
  const selectedStep = chartStep(step, range)
  const seconds = new Intl.NumberFormat(locale, {
    style: 'unit',
    unit: 'second',
    unitDisplay: 'short',
  })
  const [filters, setFilters] = React.useState<FilterMap>(initial?.filters ?? {})
  const [quickFilters, setQuickFilters] = React.useState<string[]>(initial?.quickFilters ?? [])
  const [minimum, setMinimum] = React.useState(String(initial?.scale?.min ?? 0))
  const [maximum, setMaximum] = React.useState(String(initial?.scale?.max ?? 100))
  const [autoScale, setAutoScale] = React.useState(!initial?.scale)
  const [comparePrevious, setComparePrevious] = React.useState(initial?.comparePrevious ?? false)
  const [transform, setTransform] = React.useState<ChartTransformStep[]>(
    () => initial?.transform?.map((s) => ({ ...s })) ?? [],
  )
  const [formatStyle, setFormatStyle] = React.useState<NonNullable<ChartFormat['style']>>(
    initial?.format?.style ?? 'number',
  )
  const [currency, setCurrency] = React.useState(initial?.format?.currency ?? '')
  const [decimals, setDecimals] = React.useState<string>(
    initial?.format?.decimals != null ? String(initial.format.decimals) : '',
  )
  const [compact, setCompact] = React.useState(initial?.format?.compact ?? false)
  const [prefix, setPrefix] = React.useState(initial?.format?.prefix ?? '')
  const [suffix, setSuffix] = React.useState(initial?.format?.suffix ?? '')
  const [totalColor, setTotalColor] = React.useState<string | undefined>(
    initial?.series?.['__total__']?.color,
  )
  const [errors, setErrors] = React.useState<Record<string, string>>({})
  const [tab, setTab] = React.useState<'data' | 'display' | 'filters'>('data')

  const resource = resources.find((r) => r.id === resourceId)
  const properties = resource?.properties ?? []
  const dateProps = properties.filter(isDateProperty)
  const numericProps = properties.filter(
    (p) => !p.isArray && ['number', 'float', 'currency', 'money', 'boolean'].includes(p.type),
  )

  // Auto-select dateField when resource changes (skip the very first
  // render of edit-mode so we keep the saved value).
  React.useEffect(() => {
    if (initial?.resource === resourceId) return
    setDateField(dateProps[0]?.path ?? '')
    setField('')
    setGroupBy('')
    setGroupByLabelResource('')
    setFilters({})
    setQuickFilters([])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resourceId])

  // When opening an existing chart that predates the groupByLabelResource
  // feature (groupByLabelResource is empty but groupBy is set): auto-derive
  // the label resource so the user gets resolved labels without re-saving.
  React.useEffect(() => {
    if (groupByLabelResource || !groupBy || properties.length === 0) return
    setGroupByLabelResource(resolveGroupByLabelResource(groupBy, properties))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupBy, properties])

  const isKpi = visualisation === 'kpi'
  const timeSeries = !usesWholeRange(visualisation) && visualisation !== 'stat'
  const canGroup = timeSeries || visualisation === 'barGauge'
  const grouped = canGroup && !!groupBy
  const manualScale = visualisation === 'gauge' || (visualisation === 'barGauge' && !autoScale)

  // Omit `format` entirely while everything is at its default so old charts
  // don't accumulate noise on re-save.
  const buildFormat = (): ChartFormat | undefined => {
    const dec = decimals === '' ? undefined : Math.max(0, Math.min(6, Math.trunc(Number(decimals))))
    const fmt = {
      style: formatStyle,
      ...(formatStyle === 'currency' && currency.trim().length === 3
        ? { currency: currency.trim().toUpperCase() }
        : {}),
      ...(dec != null && Number.isFinite(dec) ? { decimals: dec } : {}),
      ...(prefix ? { prefix: prefix.slice(0, 8) } : {}),
      ...(suffix ? { suffix: suffix.slice(0, 8) } : {}),
      ...(compact ? { compact: true } : {}),
    }
    const isDefault = fmt.style === 'number' && Object.keys(fmt).length === 1
    return isDefault ? undefined : fmt
  }

  // Preserve per-series overrides saved from the widget colors dialog; the
  // builder itself only edits the single-series (__total__) color.
  const buildSeries = (): Record<string, { color?: string }> | undefined => {
    const next: Record<string, { color?: string }> = { ...initial?.series }
    if (!isKpi && !grouped) {
      if (totalColor) next.__total__ = { color: totalColor }
      else delete next.__total__
    }
    return Object.keys(next).length ? next : undefined
  }

  // Live preview for the transform/format sections — pure helpers, cheap.
  const previewFormat = React.useMemo(
    () => makeValueFormatter(buildFormat(), locale),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [formatStyle, currency, decimals, compact, prefix, suffix, locale],
  )
  const PREVIEW_SAMPLE = formatStyle === 'percent' && !transform.length ? 0.995 : 1234
  const previewText = `${PREVIEW_SAMPLE} → ${previewFormat(applyTransform(PREVIEW_SAMPLE, transform))}`

  const handleFilterChange = (path: string, value: FilterCriterion | null): void => {
    setFilters((prev) => {
      const next = { ...prev }
      if (value === null) delete next[path]
      else next[path] = value
      return next
    })
  }

  const toggleQuickFilter = (path: string): void => {
    setQuickFilters((prev) =>
      prev.includes(path) ? prev.filter((p) => p !== path) : [...prev, path],
    )
  }

  const handleSave = (): void => {
    const now = new Date().toISOString()
    const candidate: ChartDefInput = {
      id: initial?.id ?? uuidv7(),
      title: title.trim() || resource?.name || resourceId,
      resource: resourceId,
      visualisation,
      dateField,
      step: usesWholeRange(visualisation) ? 'all' : selectedStep,
      refreshSeconds: refresh,
      missingValues: usesWholeRange(visualisation) ? undefined : missing,
      thresholds: colors,
      metric,
      width: initial?.width,
      layout: initial?.layout,
      scale: manualScale
        ? {
            min: minimum.trim() ? Number(minimum) : NaN,
            max: maximum.trim() ? Number(maximum) : NaN,
          }
        : undefined,
      topN,
      filters,
      quickFilters: quickFilters.filter((p) => properties.some((q) => q.path === p)),
      timeRange,
      order: initial?.order,
      // Preserve groupId on edit — the builder does not (yet) change group
      // membership directly; groups are managed from the dashboard tab strip.
      ...(initial?.groupId ? { groupId: initial.groupId } : {}),
      createdAt: initial?.createdAt ?? now,
      updatedAt: now,
      field: metric !== 'count' && field ? field : undefined,
      groupBy: grouped ? groupBy : undefined,
      groupByLabelResource: grouped && groupByLabelResource ? groupByLabelResource : undefined,
      transform,
      // Compare is only meaningful for time-series without a breakdown.
      comparePrevious:
        timeSeries && !isHistory(visualisation) && !grouped ? comparePrevious : false,
      format: buildFormat(),
      series: buildSeries(),
    }
    const result = chartDefZ.safeParse(candidate)
    if (!result.success) {
      const fieldErrs: Record<string, string> = {}
      for (const issue of result.error.issues) {
        const key = issue.path[0]
        if (typeof key === 'string' && !fieldErrs[key]) fieldErrs[key] = issue.message
      }
      setErrors(fieldErrs)
      setTab(fieldErrs.thresholds ? 'display' : 'data')
      return
    }
    setErrors({})
    onSave(result.data)
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent
        labels={{ close: t('common:close') }}
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto"
      >
        <DialogHeader>
          <DialogTitle>{initial ? t('chart:editChart') : t('chart:newChart')}</DialogTitle>
        </DialogHeader>

        <Tabs
          value={tab}
          onValueChange={(v) => setTab(v as 'data' | 'display' | 'filters')}
          className="py-1"
        >
          <TabsList>
            <TabsTrigger value="data">{t('dashboard:builder.tabData')}</TabsTrigger>
            <TabsTrigger value="display">{t('dashboard:builder.tabDisplay')}</TabsTrigger>
            <TabsTrigger value="filters">{t('dashboard:builder.tabFilters')}</TabsTrigger>
          </TabsList>

          <TabsContent value="data" className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="chart-title">{t('chart:title')}</Label>
              <Input
                id="chart-title"
                placeholder={t('chart:titlePlaceholder')}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
            {/* Visualisation (incl. KPI) */}
            <div className="space-y-1.5">
              <Label id="chart-vis-label">{t('dashboard:vis')}</Label>
              <ToggleGroup
                type="single"
                variant="outline"
                size="sm"
                aria-labelledby="chart-vis-label"
                value={visualisation}
                // Single-select groups emit '' when the active item is
                // clicked again; a chart always has a visualisation.
                onValueChange={(v) => v && setVisualisation(v as ChartVisualisation)}
                className="w-full gap-2"
              >
                {VIS_OPTIONS.map(({ value, icon, labelKey }) => (
                  <ToggleGroupItem
                    key={value}
                    value={value}
                    aria-label={t(labelKey)}
                    className="min-w-0 grow gap-1.5"
                  >
                    {icon}
                    <span>{t(labelKey)}</span>
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </div>

            {visualisation === 'stat' && (
              <p className="text-xs text-muted-foreground">{t('dashboard:statHint')}</p>
            )}
            {visualisation === 'barGauge' && (
              <div className="flex items-center gap-2">
                <Switch id="chart-auto-scale" checked={autoScale} onCheckedChange={setAutoScale} />
                <Label htmlFor="chart-auto-scale">{t('dashboard:autoScale')}</Label>
              </div>
            )}
            {manualScale && (
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="chart-min">{t('dashboard:scaleMin')}</Label>
                  <Input
                    id="chart-min"
                    type="number"
                    step="any"
                    value={minimum}
                    onChange={(e) => setMinimum(e.target.value)}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="chart-max">{t('dashboard:scaleMax')}</Label>
                  <Input
                    id="chart-max"
                    type="number"
                    step="any"
                    value={maximum}
                    onChange={(e) => setMaximum(e.target.value)}
                  />
                </div>
                {errors.scale && (
                  <p role="alert" className="col-span-2 text-xs text-destructive">
                    {t('dashboard:scaleError')}
                  </p>
                )}
              </div>
            )}

            {/* Resource */}
            <div className="space-y-1.5">
              <Label htmlFor="chart-resource">{t('chart:resource')}</Label>
              <Select value={resourceId} onValueChange={(v) => setResourceId(v)}>
                <SelectTrigger id="chart-resource">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {resources.map((r) => (
                      <SelectItem key={r.id} value={r.id}>
                        {r.name}
                        {r.name !== r.id && (
                          <span className="ml-1.5 text-xs text-muted-foreground">({r.id})</span>
                        )}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
              {errors.resource && <p className="text-xs text-destructive">{errors.resource}</p>}
            </div>

            {/* Date field — required, drives the X-axis bucketing */}
            <div className="space-y-1.5">
              <Label htmlFor="chart-datefield">{t('dashboard:builder.dateField')}</Label>
              <Select
                value={dateField || NONE}
                onValueChange={(v) => setDateField(v === NONE ? '' : v)}
              >
                <SelectTrigger id="chart-datefield">
                  <SelectValue placeholder={t('chart:selectField')} />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value={NONE}>{t('chart:selectField')}</SelectItem>
                    {(dateProps.length > 0 ? dateProps : properties).map((p) => (
                      <SelectItem key={p.path} value={p.path}>
                        {p.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                {t('dashboard:builder.dateFieldHint')}
              </p>
              {errors.dateField && <p className="text-xs text-destructive">{errors.dateField}</p>}
            </div>

            {/* Metric + field */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="chart-metric">{t('chart:metric')}</Label>
                <Select value={metric} onValueChange={(v) => setMetric(v as AggregationOpName)}>
                  <SelectTrigger id="chart-metric">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {METRICS.map((m) => (
                        <SelectItem key={m} value={m}>
                          {t(`dashboard:metric${cap(m)}`)}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>

              {metric !== 'count' && (
                <div className="space-y-1.5">
                  <Label htmlFor="chart-field">{t('chart:aggregateField')}</Label>
                  <Select
                    value={field || NONE}
                    onValueChange={(v) => setField(v === NONE ? '' : v)}
                  >
                    <SelectTrigger id="chart-field">
                      <SelectValue placeholder={t('chart:selectField')} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectItem value={NONE}>{t('chart:selectField')}</SelectItem>
                        {numericProps.map((p) => (
                          <SelectItem key={p.path} value={p.path}>
                            {p.label}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                  {errors.field && (
                    <p className="text-xs text-destructive">{t('chart:selectField')}</p>
                  )}
                </div>
              )}
            </div>

            {metric === 'delta' || metric === 'rate' ? (
              <p className="text-xs text-muted-foreground">{t('dashboard:changeHint')}</p>
            ) : status ||
              (metric !== 'count' &&
                numericProps.some((p) => p.path === field && p.type === 'boolean')) ? (
              <p className="text-xs text-muted-foreground">{t('dashboard:probeHint')}</p>
            ) : null}

            {/* Secondary groupBy + topN */}
            {canGroup && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="chart-groupby">{t('dashboard:builder.secondaryGroupBy')}</Label>
                  <Select
                    value={groupBy || NONE}
                    onValueChange={(v) => {
                      const path = v === NONE ? '' : v
                      setGroupBy(path)
                      setGroupByLabelResource(resolveGroupByLabelResource(path, properties))
                    }}
                  >
                    <SelectTrigger id="chart-groupby">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectItem value={NONE}>{t('dashboard:builder.noBreakdown')}</SelectItem>
                        {properties
                          .filter((p) => isGroupable(p) && p.path !== dateField)
                          .map((p) => (
                            <SelectItem key={p.path} value={p.path}>
                              {p.label}
                            </SelectItem>
                          ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </div>

                {groupBy && (
                  <div className="space-y-1.5">
                    <Label htmlFor="chart-topn">{t('dashboard:builder.topN')}</Label>
                    <Input
                      id="chart-topn"
                      type="number"
                      min={1}
                      max={50}
                      value={topN}
                      onChange={(e) =>
                        setTopN(Math.max(1, Math.min(50, Number(e.target.value) || 10)))
                      }
                    />
                  </div>
                )}
              </div>
            )}

            {/* Default time-range preset. Custom ranges are picked on the
              widget toolbar — not in the builder. */}
            <div className="space-y-1.5">
              <Label id="chart-range-label">{t('dashboard:builder.range')}</Label>
              <ToggleGroup
                type="single"
                variant="outline"
                size="sm"
                aria-labelledby="chart-range-label"
                value={timeRange.preset}
                onValueChange={(v) => {
                  if (v === 'custom' && initial?.timeRange.preset === 'custom')
                    setTimeRange(initial.timeRange)
                  else if (v) setTimeRange({ preset: v as Exclude<TimeRangePreset, 'custom'> })
                  if (v) setStep(preferredStep(v as TimeRangePreset))
                }}
                className="w-full gap-2"
              >
                {initial?.timeRange.preset === 'custom' && (
                  <ToggleGroupItem value="custom">{t('dashboard:range.custom')}</ToggleGroupItem>
                )}
                {PRESETS.map((p) => (
                  <ToggleGroupItem key={p} value={p} className="flex-1 min-w-[4rem]">
                    {t(`dashboard:range.${p}`)}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {!usesWholeRange(visualisation) && (
                <div className="space-y-1.5">
                  <Label htmlFor="chart-step">{t('chart:step')}</Label>
                  <Select value={selectedStep} onValueChange={(v) => setStep(v as AggregationStep)}>
                    <SelectTrigger id="chart-step">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        {STEPS.map((s) => (
                          <SelectItem key={s} value={s} disabled={chartStep(s, range) !== s}>
                            {t(`chart:step${cap(s)}`)}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </div>
              )}
              <div className="space-y-1.5">
                <Label htmlFor="chart-refresh">{t('dashboard:refresh')}</Label>
                <Select
                  value={String(refresh)}
                  onValueChange={(v) => setRefresh(refreshSecondsZ.parse(Number(v)))}
                >
                  <SelectTrigger id="chart-refresh">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {refreshSecondsZ.options.map(({ value }) => (
                        <SelectItem key={value} value={String(value)}>
                          {value ? seconds.format(value) : t('dashboard:off')}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="display" className="space-y-4">
            {!usesWholeRange(visualisation) && (
              <div className="space-y-1.5">
                <Label htmlFor="chart-missing">{t('dashboard:missing')}</Label>
                <Select value={missing} onValueChange={(v) => setMissing(missingValuesZ.parse(v))}>
                  <SelectTrigger id="chart-missing">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {missingValuesZ.options.map((m) => (
                        <SelectItem key={m} value={m}>
                          {t(`dashboard:${m}`)}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>
            )}
            <ThresholdEditor
              value={colors}
              required={status}
              error={!!errors.thresholds}
              onChange={setThresholds}
            />
            {/* Previous-period compare — time-series without breakdown only. */}
            {timeSeries && !isHistory(visualisation) && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Label htmlFor="chart-compare">{t('dashboard:builder.comparePrevious')}</Label>
                    <InfoTooltip content={t('dashboard:builder.comparePreviousHint')} />
                  </div>
                  <Switch
                    id="chart-compare"
                    checked={!groupBy && comparePrevious}
                    disabled={!!groupBy}
                    onCheckedChange={setComparePrevious}
                    aria-label={t('dashboard:builder.comparePrevious')}
                  />
                </div>
                {!!groupBy && (
                  <p className="text-xs text-muted-foreground">
                    {t('dashboard:builder.comparePreviousDisabled')}
                  </p>
                )}
              </div>
            )}

            {/* Value transform — ordered scalar pipeline (e.g. cents → dollars). */}
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5">
                <Label>{t('dashboard:builder.transform')}</Label>
                <InfoTooltip content={t('dashboard:builder.transformHint')} />
              </div>
              {transform.map((step, i) => (
                <div key={i} className="flex items-center gap-2">
                  <Select
                    value={step.op}
                    onValueChange={(v) =>
                      setTransform((prev) =>
                        prev.map((s, j) =>
                          j === i ? { ...s, op: v as ChartTransformStep['op'] } : s,
                        ),
                      )
                    }
                  >
                    <SelectTrigger className="w-40" aria-label={t('dashboard:builder.transform')}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        {TRANSFORM_OPS.map((op) => (
                          <SelectItem key={op} value={op}>
                            {t(`dashboard:builder.op${cap(op)}`)}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                  <Input
                    type="number"
                    className="w-28"
                    value={Number.isFinite(step.value) ? step.value : ''}
                    onChange={(e) =>
                      setTransform((prev) =>
                        prev.map((s, j) => (j === i ? { ...s, value: Number(e.target.value) } : s)),
                      )
                    }
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-8"
                    onClick={() => setTransform((prev) => prev.filter((_, j) => j !== i))}
                    aria-label={t('dashboard:builder.transformRemove')}
                  >
                    <X className="size-4" />
                  </Button>
                </div>
              ))}
              {transform.length < 8 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setTransform((prev) => [...prev, { op: 'divide', value: 100 }])}
                >
                  <Plus className="size-4 mr-1" />
                  {t('dashboard:builder.transformAdd')}
                </Button>
              )}
            </div>

            {/* Value format */}
            <div className="space-y-1.5">
              <Label>{t('dashboard:builder.format')}</Label>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="chart-format-style" className="text-xs text-muted-foreground">
                    {t('dashboard:builder.formatStyle')}
                  </Label>
                  <Select
                    value={formatStyle}
                    onValueChange={(v) => {
                      if (v === 'percent' && !decimals) setDecimals('2')
                      if (v === 'percent' && maximum === '100' && !initial?.scale) setMaximum('1')
                      if (
                        v !== 'percent' &&
                        formatStyle === 'percent' &&
                        maximum === '1' &&
                        !initial?.scale
                      )
                        setMaximum('100')
                      setFormatStyle(v as NonNullable<ChartFormat['style']>)
                    }}
                  >
                    <SelectTrigger id="chart-format-style">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        {FORMAT_STYLES.map((s) => (
                          <SelectItem key={s} value={s}>
                            {t(`dashboard:builder.format${cap(s)}`)}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </div>
                {formatStyle === 'currency' && (
                  <div className="space-y-1">
                    <Label
                      htmlFor="chart-format-currency"
                      className="text-xs text-muted-foreground"
                    >
                      {t('dashboard:builder.formatCurrencyCode')}
                    </Label>
                    <Input
                      id="chart-format-currency"
                      placeholder="USD"
                      maxLength={3}
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value.toUpperCase())}
                    />
                  </div>
                )}
                {formatStyle !== 'duration' && (
                  <div className="space-y-1">
                    <Label
                      htmlFor="chart-format-decimals"
                      className="text-xs text-muted-foreground"
                    >
                      {t('dashboard:builder.formatDecimals')}
                    </Label>
                    <Input
                      id="chart-format-decimals"
                      type="number"
                      min={0}
                      max={6}
                      value={decimals}
                      onChange={(e) => setDecimals(e.target.value)}
                    />
                  </div>
                )}
                <div className="space-y-1">
                  <Label htmlFor="chart-format-prefix" className="text-xs text-muted-foreground">
                    {t('dashboard:builder.formatPrefix')} / {t('dashboard:builder.formatSuffix')}
                  </Label>
                  <div className="flex gap-2">
                    <Input
                      id="chart-format-prefix"
                      maxLength={8}
                      placeholder={t('dashboard:builder.formatPrefix')}
                      value={prefix}
                      onChange={(e) => setPrefix(e.target.value)}
                    />
                    <Input
                      maxLength={8}
                      placeholder={t('dashboard:builder.formatSuffix')}
                      value={suffix}
                      onChange={(e) => setSuffix(e.target.value)}
                      aria-label={t('dashboard:builder.formatSuffix')}
                    />
                  </div>
                </div>
                {formatStyle !== 'duration' && (
                  <div className="flex items-center justify-between gap-2 sm:col-span-2">
                    <Label htmlFor="chart-format-compact">
                      {t('dashboard:builder.formatCompact')}
                    </Label>
                    <Switch
                      id="chart-format-compact"
                      checked={compact}
                      onCheckedChange={setCompact}
                    />
                  </div>
                )}
              </div>
              <p className="text-xs text-muted-foreground tabular-nums">{previewText}</p>
            </div>

            {/* Series color — single-series charts; breakdown colors are edited
              from the widget menu once the series are known. */}
            {!isKpi && !grouped && !status && (
              <div className="space-y-1.5">
                <Label>{t('dashboard:builder.color')}</Label>
                <ColorSwatchPicker
                  value={totalColor}
                  onChange={setTotalColor}
                  presets={CHART_COLOR_PRESETS}
                  labels={{
                    custom: t('dashboard:widget.colorCustom'),
                    pick: t('dashboard:widget.colorPick'),
                    auto: t('dashboard:widget.colorAuto'),
                  }}
                />
              </div>
            )}
          </TabsContent>

          <TabsContent value="filters" className="space-y-4">
            {/* Filters — one row per property, with a checkbox to mark the
              filter as a "quick filter" (exposed above the chart for inline
              tweaking on the dashboard). Reference fields use a combobox. */}
            {properties.length > 0 ? (
              <div className="space-y-1.5">
                <Label>{t('dashboard:builder.filters')}</Label>
                <p className="text-xs text-muted-foreground">
                  {t('dashboard:builder.filtersHint')}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3">
                  {properties.filter(isFilterable).map((p) => {
                    const exposed = quickFilters.includes(p.path)
                    return (
                      <div key={p.path} className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <Label
                            htmlFor={`flt-${p.path}`}
                            className="text-xs text-muted-foreground"
                          >
                            {p.label}
                          </Label>
                          <Switch
                            checked={exposed}
                            onCheckedChange={() => toggleQuickFilter(p.path)}
                            aria-label={t('dashboard:builder.quickFilterToggle').replace(
                              '{field}',
                              p.label,
                            )}
                            title={t('dashboard:builder.quickFilterHint')}
                          />
                        </div>
                        <PropertyFilterInput
                          property={p}
                          resourceId={resourceId}
                          value={filters[p.path]}
                          onChange={(v) => handleFilterChange(p.path, v)}
                          inputId={`flt-${p.path}`}
                        />
                      </div>
                    )
                  })}
                </div>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">{t('dashboard:builder.filtersEmpty')}</p>
            )}
          </TabsContent>
        </Tabs>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t('common:cancel')}
          </Button>
          <Button onClick={handleSave} disabled={!resourceId || !dateField}>
            {t('chart:saveChart')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1)

/**
 * Property is exposable as a filter. Excludes ids, array fields, free-form
 * blobs (json/mixed/richtext), media fields, and virtual relation columns
 * (we keep the underlying FK column so we don't list `authorId` and `author`
 * twice).
 */
function isFilterable(p: PropertyJSON): boolean {
  if (p.isId) return false
  if (p.isArray) return false
  if (p.type === 'json' || p.type === 'mixed') return false
  if (p.type === 'richtext' || p.type === 'markdown' || p.type === 'textarea') return false
  if (p.type === 'previewMedia' || p.type === 'file') return false
  // Drop virtual relation columns (full objects) — keep FK siblings instead.
  if (p.type === 'reference' && !p.isArray) {
    const path = p.path
    if (!(path.endsWith('Id') || path.endsWith('_id'))) return false
  }
  return true
}

/**
 * Resolve which resource to use for groupBy label resolution.
 *
 * 1. If the property itself is `type: 'reference'` (virtual relation field),
 *    use its `reference` resource id directly — same mechanism as the record
 *    title display in resource forms.
 * 2. If it is a raw FK column (e.g. `authorId`), look for a sibling property
 *    whose path is the FK name without the trailing `Id`/`_id` suffix AND
 *    has `reference` set. Covers the Prisma/Drizzle naming convention.
 */
function resolveGroupByLabelResource(
  path: string,
  properties: ReadonlyArray<{ path: string; type: string; reference: string | null }>,
): string {
  if (!path) return ''
  const prop = properties.find((p) => p.path === path)
  if (!prop) return ''
  // Direct reference property (virtual relation).
  if (prop.reference) return prop.reference
  // FK column heuristic: strip Id / _id suffix and look for sibling.
  const base = prop.path.endsWith('_id')
    ? prop.path.slice(0, -3)
    : prop.path.endsWith('Id')
      ? prop.path.slice(0, -2)
      : ''
  if (base) {
    const sibling = properties.find((p) => p.path === base && p.reference)
    if (sibling?.reference) return sibling.reference
  }
  return ''
}

function ThresholdEditor({
  value,
  required,
  error,
  onChange,
}: {
  value: ChartThresholds | undefined
  required: boolean
  error: boolean
  onChange: (value: ChartThresholds | undefined) => void
}): React.ReactElement {
  const { t } = useI18n()
  const update = (index: number, patch: Partial<ChartThresholds['steps'][number]>) => {
    if (value)
      onChange({
        ...value,
        steps: value.steps.map((s, i) => (i === index ? { ...s, ...patch } : s)),
      })
  }
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={required ? undefined : 'chart-thresholds'}>
          {t('dashboard:thresholds')}
        </Label>
        {!required && (
          <Switch
            id="chart-thresholds"
            checked={!!value}
            onCheckedChange={(v) => onChange(v ? availabilityColors : undefined)}
          />
        )}
      </div>
      {value && (
        <>
          <p className="text-xs text-muted-foreground">{t('dashboard:thresholdHint')}</p>
          <div className="flex items-center gap-2">
            <Input
              className="w-12 p-1"
              id="chart-base"
              type="color"
              value={value.base}
              onChange={(e) => onChange({ ...value, base: e.target.value })}
            />
            <Label htmlFor="chart-base">{t('dashboard:baseColor')}</Label>
          </div>
          {value.steps.map(({ from, color }, i) => (
            <div key={i} className="flex items-center gap-2">
              <Input
                type="color"
                className="w-12 p-1"
                aria-label={t('dashboard:builder.color')}
                value={color}
                onChange={(e) => update(i, { color: e.target.value })}
              />
              <span>≥</span>
              <Input
                className="min-w-0 flex-1"
                type="number"
                step="any"
                aria-label={t('dashboard:thresholds')}
                value={Number.isFinite(from) ? from : ''}
                onChange={(e) => update(i, { from: e.target.valueAsNumber })}
              />
              <Button
                variant="ghost"
                size="icon"
                disabled={value.steps.length === 1}
                aria-label={t('common:delete')}
                onClick={() => onChange({ ...value, steps: value.steps.filter((_, j) => i !== j) })}
              >
                <X />
              </Button>
            </div>
          ))}
          {error && (
            <p role="alert" className="text-xs text-destructive">
              {t('dashboard:thresholdError')}
            </p>
          )}
          {value.steps.length < 8 && (
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                onChange({
                  ...value,
                  steps: [...value.steps, { from: value.steps.at(-1)!.from + 1, color: '#e59719' }],
                })
              }
            >
              <Plus />
              {t('dashboard:addThreshold')}
            </Button>
          )}
        </>
      )}
    </div>
  )
}
