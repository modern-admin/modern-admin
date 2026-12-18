// Dashboard tile rendering one ChartDef. Phase 10 brings:
//  • Per-widget toolbar (step / range / SQL toggle) — changes persist
//    via `onUpdate` so a tweak survives reload without re-opening the builder.
//  • Time-series chart (date X-axis, value Y-axis) with multi-series via
//    secondary `groupBy`. The UI handles missing buckets.
//  • KPI mode = `step: 'all'` — sums the single bucket and shows period-over-
//    period delta.
//  • Graceful degradation when the adapter cannot do time-series aggregation
//    (e.g. non-relational DB) — shows a friendly message instead of erroring.

import * as React from 'react'
import {
  CalendarRange,
  MoreHorizontal,
  Pencil,
  Trash2,
  RefreshCw,
  Code,
  Copy,
  Check,
  FolderSymlink,
  AlertTriangle,
  ArrowUp,
  ArrowDown,
  Palette,
} from 'lucide-react'
import {
  cn,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  TimeSeriesChart,
  KpiCard,
  DatePicker,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Button,
  Field,
  FieldGroup,
  FieldLabel,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
  paletteFor,
  dateFnsLocale,
  Alert,
  AlertDescription,
} from '@modern-admin/ui'
import type { PropertyJSON } from '../types.js'
import type {
  ChartDef,
  ChartDefInput,
  AggregationStep,
  FilterCriterion,
  FilterInput,
  FilterMap,
  TimeRange,
  TimeRangePreset,
} from '@modern-admin/core'
import { useTimeSeries, useResource } from '../hooks.js'
import { useI18n } from '../i18n.js'
import { resolveRange } from '../use-dashboard-charts.js'
import {
  chartStep,
  fillTimeSeries,
  generateBuckets,
  makeLabelFormatter,
  makeTickFormatter,
} from '../dashboard/time-series.js'
import {
  applyTransform,
  transformSeries,
  makeValueFormatter,
  makeAxisFormatter,
} from '../dashboard/value-format.js'
import {
  alignPreviousSeries,
  PREVIOUS_KEY_PREFIX,
  serverPreviousRangeOf,
  sumSeries,
  computeDelta,
} from '../dashboard/compare.js'
import { drilldownFilters } from '../dashboard/drilldown.js'
import {
  timeRangePresetZ,
  aggregationStepZ,
  subdayMillis,
  resolveGroupByLabelResource,
} from '@modern-admin/core'
import { HistoryPanel } from './history-panel.js'
import {
  defaultMissing,
  isHistory,
  preferredStep,
  thresholdColor,
} from '../dashboard/monitoring.js'
import { MetricPanel } from './metric-panel.js'
import { ChartSeriesColorsDialog } from './chart-series-colors-dialog.js'
import { PropertyFilterInput } from './property-filter-input.js'
import type { TimeSeriesQuery, TimeSeriesSeries } from '../client.js'
import type { ChartTransformStep } from '@modern-admin/core'

const PRESETS = timeRangePresetZ.options
const STEPS = aggregationStepZ.exclude(['all']).options

export interface ChartWidgetProps {
  preview?: boolean
  fill: boolean
  editingLayout: boolean
  config: ChartDef
  onEdit(): void
  onDelete(): void
  onMove?(): void
  onOpenRecords?(resource: string, filters: FilterMap): void
  /** Called when the user tweaks step / range directly on the widget. */
  onUpdate(input: ChartDefInput): void
}

export function ChartWidget({
  preview = false,
  config,
  fill,
  editingLayout,
  onEdit,
  onDelete,
  onMove,
  onOpenRecords,
  onUpdate,
}: ChartWidgetProps): React.ReactElement {
  const { t, locale } = useI18n()

  const isKpi = config.visualisation === 'kpi'
  const initialRange = React.useMemo(() => resolveRange(config.timeRange), [config.timeRange])
  const renderStep = isKpi ? 'all' : chartStep(config.step, initialRange)

  // Previous-period overlay is only meaningful without a breakdown: top-N is
  // computed independently per window, so grouped series keys aren't stable.
  const compareActive =
    renderStep !== 'all' &&
    !isHistory(config.visualisation) &&
    config.visualisation !== 'stat' &&
    config.comparePrevious === true &&
    !config.groupBy

  // If the saved ChartDef pre-dates the groupByLabelResource feature (i.e.,
  // groupBy is set but groupByLabelResource is not), derive it from the
  // resource's property metadata so labels resolve without requiring a re-save.
  const resourceConfig = useResource(config.resource)
  const effectiveLabelResource = React.useMemo(() => {
    if (config.groupByLabelResource) return config.groupByLabelResource
    if (!config.groupBy || !resourceConfig) return undefined
    return resolveGroupByLabelResource(config.groupBy, resourceConfig.properties) || undefined
  }, [config.groupBy, config.groupByLabelResource, resourceConfig])

  const query = React.useMemo<TimeSeriesQuery>(
    () => ({
      resource: config.resource,
      dateField: config.dateField,
      step: renderStep as TimeSeriesQuery['step'],
      metric: config.metric,
      ...initialRange,
      ...(config.field ? { field: config.field } : {}),
      ...(!isKpi && config.groupBy ? { groupBy: config.groupBy } : {}),
      ...(!isKpi && config.groupBy ? { topN: config.topN } : {}),
      ...(!isKpi && config.groupBy && effectiveLabelResource
        ? { groupByLabelResource: effectiveLabelResource }
        : {}),
      ...(Object.keys(config.filters).length ? { filters: config.filters } : {}),
      ...(isKpi || compareActive ? { comparePrevious: true as const } : {}),
    }),
    [config, initialRange, isKpi, compareActive, renderStep, effectiveLabelResource],
  )

  const { data, isLoading, isError, refetch, isFetching } = useTimeSeries(query, config)
  const range = data?.window ?? initialRange
  const missing = config.missingValues ?? defaultMissing(config)
  const canDrillDown =
    !!onOpenRecords &&
    !editingLayout &&
    config.metric === 'count' &&
    renderStep !== 'all' &&
    data?.supported === true &&
    data.drilldownSupported !== false &&
    !data.truncated
  const groupProperty = resourceConfig?.properties.find((p) => p.path === query.groupBy)
  const pointAction = (date: string, key: string, sourceDate?: string) => {
    if (!canDrillDown || !onOpenRecords) return undefined
    const previous = key.startsWith(PREVIOUS_KEY_PREFIX) && sourceDate !== undefined
    const sourceKey = previous ? key.slice(PREVIOUS_KEY_PREFIX.length) : key
    const sourceSeries = previous ? data.previous : data.series
    if (
      !sourceSeries
        ?.find((s) => s.key === sourceKey)
        ?.points.some((point) => point.date === (sourceDate ?? date) && point.value > 0)
    )
      return undefined
    const window = previous ? serverPreviousRangeOf(range) : range
    const filters =
      window &&
      drilldownFilters(query, window, renderStep, sourceDate ?? date, sourceKey, groupProperty)
    return filters ? () => onOpenRecords(config.resource, filters) : undefined
  }

  const refreshLabel = data?.rollup?.refreshedAt
    ? t('dashboard:widget.rollupStatus')
        .replace('{cached}', String(data.rollup.cached))
        .replace('{computed}', String(data.rollup.computed))
        .replace('{time}', new Date(data.rollup.refreshedAt).toLocaleString(locale))
    : t('common:refresh')

  const [showSql, setShowSql] = React.useState(false)
  const [sqlCopied, setSqlCopied] = React.useState(false)

  // Draft from/to — only committed when the user clicks Apply.
  // Seeded from `config.timeRange` when preset changes to 'custom'.
  const [rangeOpen, setRangeOpen] = React.useState(false)
  const [draftFrom, setDraftFrom] = React.useState(range.from)
  const [draftTo, setDraftTo] = React.useState(range.to)

  // Quick filters exposed inline in the toolbar, alongside the date range
  // controls. Each change applies immediately — no separate Apply step.
  const quickFilterPaths = config.quickFilters ?? []

  // Mutators — persisted by the parent via `onUpdate(updatedDef)`.
  const update = (patch: Partial<ChartDefInput>): void => {
    onUpdate({ ...config, ...patch, updatedAt: new Date().toISOString() })
  }

  const applyQuickFilter = (path: string, value: FilterCriterion | null): void => {
    const next: FilterMap = { ...config.filters }
    if (value === null) delete next[path]
    else next[path] = value
    update({ filters: next })
  }

  const onPresetChange = (preset: TimeRangePreset): void => {
    if (preset === 'custom') {
      // Seed draft with the currently resolved window — user can then narrow
      // it and click Apply without triggering an immediate refetch.
      setDraftFrom(range.from.slice(0, 10))
      setDraftTo(range.to.slice(0, 10))
      setRangeOpen(true)
      update({
        timeRange: {
          preset: 'custom',
          from: range.from.slice(0, 10),
          to: range.to.slice(0, 10),
        } as TimeRange,
      })
    } else {
      update({
        timeRange: { preset } as TimeRange,
        ...(renderStep !== 'all' && (subdayMillis(renderStep) || preferredStep(preset) !== 'day')
          ? { step: preferredStep(preset) }
          : {}),
      })
    }
  }

  const applyCustomRange = (): void => {
    if (draftFrom && draftTo && draftFrom <= draftTo) {
      setRangeOpen(false)
      update({
        timeRange: { preset: 'custom', from: draftFrom, to: draftTo } as TimeRange,
      })
    }
  }

  const onStepChange = (step: AggregationStep): void => {
    if (step === 'all') return // KPI is selected via the builder, not the toolbar
    update({ step })
  }

  const heightClass =
    fill || isHistory(config.visualisation) ? 'h-full' : isKpi ? 'h-32' : 'h-[320px]'

  const resolvedLabels = data?.resolvedLabels
  const seriesLabel = React.useCallback(
    (key: string): string => {
      if (key === '__total__') return t('dashboard:seriesTotal')
      if (key === '__other__') return t('dashboard:seriesOther')
      if (key === '__null__') return t('dashboard:seriesNull')
      return resolvedLabels?.[key] ?? key
    },
    [resolvedLabels, t],
  )

  const valueFormatter = React.useMemo(
    () => makeValueFormatter(config.format, locale),
    [config.format, locale],
  )
  const axisValueFormatter = React.useMemo(
    () => makeAxisFormatter(config.format, locale),
    [config.format, locale],
  )

  const chartSeries = React.useMemo(() => {
    // A stat reports the latest observed bucket. Do not invent a zero after
    // the last measurement when a time window extends beyond the source data.
    const raw = data?.series ?? []
    const prepared =
      renderStep === 'all'
        ? raw.map((s) => ({ ...s, label: seriesLabel(s.key) }))
        : prepareSeries(raw, range, renderStep, seriesLabel, missing)
    if (config.visualisation === 'stat') {
      for (const [i, series] of prepared.entries()) {
        const dates = raw[i]!.points.map((point) => point.date).sort()
        series.points = series.points.filter(
          (point) => dates.length && point.date >= dates[0]! && point.date <= dates.at(-1)!,
        )
      }
    }
    const primary = transformSeries(prepared, config.transform).map((s) => {
      const color = config.series?.[s.key]?.color
      return {
        ...s,
        color,
        tooltipHint:
          canDrillDown && s.key === '__other__'
            ? t('dashboard:widget.otherRecordsUnavailable')
            : undefined,
      }
    })
    if (!compareActive || !data?.previous?.length) return primary
    const prevRange = serverPreviousRangeOf(range)
    if (!prevRange) return primary
    const currentBuckets = generateBuckets(range.from, range.to, renderStep)
    const overlays = transformSeries(
      alignPreviousSeries(data.previous, prevRange, currentBuckets, renderStep, missing),
      config.transform,
    ).map((s) => ({
      key: s.key,
      label: t('dashboard:widget.previousSeries').replace('{label}', seriesLabel(s.sourceKey)),
      points: s.points,
      dashed: true,
      hiddenWith: s.sourceKey,
    }))
    return [...primary, ...overlays]
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    data?.series,
    data?.previous,
    range.from,
    range.to,
    renderStep,
    seriesLabel,
    compareActive,
    config.transform,
    missing,
    config.visualisation,
    config.series,
    canDrillDown,
    t,
  ])

  // Period-over-period delta on raw (pre-transform) totals.
  const delta = React.useMemo(
    () =>
      compareActive && data && (config.metric === 'count' || config.metric === 'sum')
        ? computeDelta(sumSeries(data.series), sumSeries(data.previous))
        : null,
    [compareActive, data, config.metric],
  )

  const [colorsOpen, setColorsOpen] = React.useState(false)
  // Effective colors for the dialog rows: override or palette by index
  // among primary (non-dashed) series — matches TimeSeriesChart's slots.
  const colorItems = React.useMemo(() => {
    const primary = chartSeries.filter((s) => !('dashed' in s) || !s.dashed)
    const palette = paletteFor(primary.length)
    return primary.map((s, i) => ({
      key: s.key,
      label: s.label,
      override: config.series?.[s.key]?.color,
      auto: palette[i]!,
    }))
  }, [chartSeries, config.series])

  const saveSeriesColors = (overrides: Record<string, string>): void => {
    // Preserve overrides for series not currently rendered (other windows /
    // filters may surface different groupBy values).
    const next: Record<string, { color?: string }> = { ...config.series }
    for (const item of colorItems) delete next[item.key]
    for (const [key, color] of Object.entries(overrides)) next[key] = { color }
    update({ series: next })
    setColorsOpen(false)
  }

  // Adapter cannot do time-series — friendly message, no toolbar churn.
  const unsupported = data && data.supported === false

  return (
    <Card className={cn('flex flex-col @container', fill && 'h-full overflow-hidden')}>
      <CardHeader
        className={cn(
          'flex flex-row items-center justify-between gap-2 p-3 pb-2 sm:p-3 sm:pb-2',
          editingLayout && 'pl-9 pr-16 sm:pl-9 sm:pr-16',
        )}
      >
        <CardTitle className="flex min-w-0 items-center gap-2 text-sm font-medium pr-2">
          <span className="truncate" title={config.title}>
            {config.title || t('chart:untitled')}
          </span>
          {delta && !editingLayout && (
            <span
              title={t('dashboard:widget.previousPeriod')}
              className={`inline-flex shrink-0 items-center gap-0.5 rounded-full px-1.5 py-0.5 text-xs font-medium tabular-nums ${
                delta.direction === 'up'
                  ? 'bg-success/10 text-success'
                  : delta.direction === 'down'
                    ? 'bg-destructive/10 text-destructive'
                    : 'bg-muted text-muted-foreground'
              }`}
            >
              {delta.direction === 'up' ? (
                <ArrowUp className="size-3" />
              ) : delta.direction === 'down' ? (
                <ArrowDown className="size-3" />
              ) : null}
              {Math.abs(delta.percent)}%
            </span>
          )}
        </CardTitle>
        {!preview && !editingLayout && (
          <div className="flex items-center gap-1 shrink-0">
            {data?.sql && (
              <Button
                variant={showSql ? 'secondary' : 'ghost'}
                size="icon"
                className="size-7"
                onClick={() => setShowSql((v) => !v)}
                aria-label={t('dashboard:widget.toggleSql')}
              >
                <Code className="size-3.5" />
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              className="size-7"
              onClick={() => refetch()}
              disabled={isFetching}
              aria-label={t('common:refresh')}
              aria-description={data?.rollup?.refreshedAt ? refreshLabel : undefined}
              title={refreshLabel}
            >
              <RefreshCw className={`size-3.5 ${isFetching ? 'animate-spin' : ''}`} />
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-7"
                  aria-label={t('common:openMenu')}
                >
                  <MoreHorizontal className="size-3.5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={onEdit}>
                  <Pencil className="size-4 mr-2" />
                  {t('chart:editChart')}
                </DropdownMenuItem>
                {!isKpi && !isHistory(config.visualisation) && (
                  <DropdownMenuItem onClick={() => setColorsOpen(true)}>
                    <Palette className="size-4 mr-2" />
                    {t('dashboard:widget.editColors')}
                  </DropdownMenuItem>
                )}
                {onMove && (
                  <DropdownMenuItem onClick={onMove}>
                    <FolderSymlink className="size-4 mr-2" />
                    {t('chart:moveToGroup')}
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={onDelete}
                  className="text-destructive focus:text-destructive"
                >
                  <Trash2 className="size-4 mr-2" />
                  {t('chart:deleteChart')}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}
      </CardHeader>

      <CardContent
        className={cn(
          'flex min-h-0 flex-1 flex-col gap-3 overflow-x-hidden overflow-y-auto p-3 sm:p-3',
          editingLayout && 'pb-9 sm:pb-9',
        )}
      >
        {/* Toolbar — quick filters + step + range + window display, all in one
            row. Hidden for unsupported adapters because changing knobs would
            have no effect. Quick filters apply immediately on change. */}
        {!preview && !editingLayout && !unsupported && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            {quickFilterPaths.length > 0 &&
              resourceConfig &&
              quickFilterPaths.map((path) => {
                const prop = resourceConfig.properties.find((p) => p.path === path)
                if (!prop) return null
                return (
                  <QuickFilterInput
                    key={path}
                    property={prop}
                    resourceId={config.resource}
                    placeholder={prop.label}
                    value={config.filters[path]}
                    onChange={(v) => applyQuickFilter(path, v)}
                  />
                )
              })}
            {renderStep !== 'all' && (
              <Select value={renderStep} onValueChange={(v) => onStepChange(v as AggregationStep)}>
                <SelectTrigger className="h-8 px-2 text-xs w-auto" aria-label={t('chart:step')}>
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
            )}
            <Select
              value={config.timeRange.preset}
              onValueChange={(v) => onPresetChange(v as TimeRangePreset)}
            >
              <SelectTrigger
                className="h-8 px-2 text-xs w-auto"
                aria-label={t('dashboard:builder.range')}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {PRESETS.map((p) => (
                    <SelectItem key={p} value={p}>
                      {t(`dashboard:range.${p}`)}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
            {config.timeRange.preset === 'custom' ? (
              <Popover open={rangeOpen} onOpenChange={setRangeOpen}>
                <PopoverTrigger asChild>
                  <Button
                    size="sm"
                    variant="outline"
                    aria-label={t('common:openCalendar')}
                    title={`${range.from} — ${range.to}`}
                    className="px-2"
                  >
                    <CalendarRange />
                    <span className="hidden tabular-nums @sm:inline">
                      {range.from} — {range.to}
                    </span>
                  </Button>
                </PopoverTrigger>
                <PopoverContent align="end" className="flex w-72 flex-col gap-3">
                  <DatePicker
                    value={draftFrom}
                    onChange={setDraftFrom}
                    aria-label={t('common:from')}
                    labels={{ openCalendar: t('common:openCalendar') }}
                    locale={dateFnsLocale(locale)}
                    className="h-8 w-full"
                    inputClassName="text-xs"
                  />
                  <DatePicker
                    value={draftTo}
                    onChange={setDraftTo}
                    aria-label={t('common:to')}
                    labels={{ openCalendar: t('common:openCalendar') }}
                    locale={dateFnsLocale(locale)}
                    className="h-8 w-full"
                    inputClassName="text-xs"
                  />
                  <Button
                    size="sm"
                    className="h-8 px-3 shrink-0"
                    onClick={applyCustomRange}
                    disabled={!draftFrom || !draftTo || draftFrom > draftTo}
                    aria-label={t('common:apply')}
                  >
                    <Check className="size-3.5 mr-1" />
                    {t('common:apply')}
                  </Button>
                </PopoverContent>
              </Popover>
            ) : (
              <span className="ml-auto hidden tabular-nums @md:inline">
                {range.from.includes('T') ? (
                  <>{formatRollingRange(range, locale)}</>
                ) : (
                  <>
                    {range.from} — {range.to}
                  </>
                )}
              </span>
            )}
          </div>
        )}

        {/* Truncation warning — adapter capped the scan, so the chart reflects
            only a subset of the window. Hidden while loading / unsupported. */}
        {!unsupported && !isError && data?.truncated && (
          <Alert variant="warning" size="sm">
            <AlertTriangle />
            <AlertDescription>{t('dashboard:widget.truncatedWarning')}</AlertDescription>
          </Alert>
        )}

        <div
          className={cn(
            fill && 'min-h-24 flex-1',
            !fill && config.visualisation === 'stat' && 'h-40',
            !fill && config.visualisation === 'heatmap' && 'h-64',
            !fill &&
              (config.visualisation === 'statusHistory' ||
                config.visualisation === 'stateTimeline') &&
              (chartSeries.length > 1 ? 'h-60' : 'h-32'),
            !fill &&
              (config.visualisation === 'gauge' || config.visualisation === 'barGauge') &&
              'h-52',
          )}
        >
          {isLoading ? (
            <Skeleton className={`${heightClass} w-full rounded-md`} />
          ) : isError ? (
            <div
              className={`flex items-center justify-center text-sm text-muted-foreground ${heightClass}`}
            >
              {t('chart:loadError')}
            </div>
          ) : unsupported ? (
            <div
              className={`flex items-center justify-center text-center text-sm text-muted-foreground px-4 ${heightClass}`}
            >
              {t('dashboard:widget.unsupported')}
            </div>
          ) : isHistory(config.visualisation) ? (
            <HistoryPanel
              kind={config.visualisation}
              booleanChecks={
                ['first', 'last', 'min', 'max'].includes(config.metric) &&
                !config.transform.length &&
                resourceConfig?.properties.some(
                  (p) => p.path === config.field && p.type === 'boolean',
                )
              }
              series={chartSeries}
              format={valueFormatter}
              tick={makeTickFormatter(renderStep, locale)}
              label={makeLabelFormatter(renderStep, locale)}
              thresholds={config.thresholds}
              range={range}
            />
          ) : config.visualisation === 'stat' ||
            config.visualisation === 'gauge' ||
            config.visualisation === 'barGauge' ? (
            <MetricPanel
              kind={config.visualisation}
              series={chartSeries}
              format={valueFormatter}
              formatDate={makeLabelFormatter(renderStep, locale)}
              scale={config.scale}
              thresholds={config.thresholds}
            />
          ) : config.visualisation === 'kpi' ? (
            <KpiBody
              data={data}
              transform={config.transform}
              formatNumber={valueFormatter}
              labels={kpiLabels(t)}
              thresholds={config.thresholds}
            />
          ) : (
            <TimeSeriesChart
              series={chartSeries}
              thresholds={config.thresholds?.steps}
              height={fill ? 'fill' : 320}
              visualisation={config.visualisation}
              tickFormatter={makeTickFormatter(renderStep, locale)}
              labelFormatter={makeLabelFormatter(renderStep, locale)}
              valueFormatter={valueFormatter}
              axisValueFormatter={axisValueFormatter}
              allowDecimals={config.metric !== 'count' || config.transform.length > 0}
              pointAction={canDrillDown ? pointAction : undefined}
              locale={locale}
              labels={{
                noData: t('chart:noData'),
                showAll: t('dashboard:widget.showAll'),
                hideAll: t('dashboard:widget.hideAll'),
                openRecords: t('dashboard:widget.openRecords'),
              }}
            />
          )}
        </div>
        {/* Captured SQL — only when the user toggled and server returned it. */}
        {!editingLayout && data?.sql && showSql && (
          <div className="relative">
            <Button
              variant="ghost"
              size="icon"
              className="absolute top-1 right-1 size-6"
              onClick={() => {
                void navigator.clipboard.writeText(data.sql ?? '')
                setSqlCopied(true)
                setTimeout(() => setSqlCopied(false), 2000)
              }}
              aria-label={sqlCopied ? t('common:copied') : t('common:copy')}
            >
              {sqlCopied ? <Check className="size-3 text-success" /> : <Copy className="size-3" />}
            </Button>
            <pre className="text-[11px] leading-snug bg-muted/50 border border-border rounded-md p-2 pr-8 overflow-x-auto whitespace-pre">
              {data.sql}
            </pre>
          </div>
        )}
      </CardContent>

      {colorsOpen && (
        <ChartSeriesColorsDialog
          items={colorItems}
          onSave={saveSeriesColors}
          onClose={() => setColorsOpen(false)}
        />
      )}
    </Card>
  )
}

// ── Helpers ──────────────────────────────────────────────────────────────

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1)

function formatRollingRange(range: { from: string; to: string }, locale: string): string {
  const showDate = range.from.slice(0, 10) !== range.to.slice(0, 10)
  const format = new Intl.DateTimeFormat(locale, {
    timeZone: 'UTC',
    hourCycle: 'h23',
    hour: '2-digit',
    minute: '2-digit',
    ...(showDate ? { month: '2-digit', day: '2-digit' } : {}),
  })
  return `${format.format(new Date(range.from))} — ${format.format(new Date(range.to))} UTC`
}

/** Compact inline filter input — label is passed as placeholder so no
 *  extra row is needed. Matches the `h-7 text-xs` sizing of toolbar controls. */
function QuickFilterInput({
  property,
  resourceId,
  placeholder,
  value,
  onChange,
}: {
  property: PropertyJSON
  resourceId: string
  placeholder?: string
  value?: FilterInput
  onChange(next: FilterCriterion | null): void
}): React.ReactElement {
  const { t } = useI18n()
  const ph = placeholder ?? property.label
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant={value ? 'secondary' : 'outline'}
          size="sm"
          className="h-8 max-w-44 text-xs"
          aria-label={t('common:filter', { label: ph })}
        >
          <span className="truncate">{ph}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80 border-border p-3" align="start">
        <FieldGroup className="gap-3">
          <Field>
            <FieldLabel>{ph}</FieldLabel>
            <PropertyFilterInput
              property={property}
              resourceId={resourceId}
              value={value}
              onChange={onChange}
            />
          </Field>
          {value && (
            <Button type="button" variant="outline" size="sm" onClick={() => onChange(null)}>
              {t('common:clear')}
            </Button>
          )}
        </FieldGroup>
      </PopoverContent>
    </Popover>
  )
}

/**
 * Align every series across the resolved date range and re-tag each
 * with its display label (so legend shows "Total" / "Other" / actual
 * groupBy values rather than the wire-format internal keys).
 */
function prepareSeries(
  series: ReadonlyArray<TimeSeriesSeries>,
  range: { from: string; to: string },
  step: AggregationStep,
  labelFor: (key: string) => string,
  missing: NonNullable<ChartDef['missingValues']>,
) {
  const filled = fillTimeSeries(
    series.map((s) => ({ key: s.key, points: s.points })),
    range.from,
    range.to,
    step,
    missing,
  )
  return filled.map((s) => ({
    key: s.key,
    label: labelFor(s.key),
    points: [...s.points],
  }))
}

interface KpiBodyProps {
  thresholds?: ChartDef['thresholds']
  data:
    | { series: ReadonlyArray<TimeSeriesSeries>; previous?: ReadonlyArray<TimeSeriesSeries> }
    | undefined
  transform: ReadonlyArray<ChartTransformStep>
  formatNumber: (n: number) => string
  labels: {
    noData: string
    deltaUp: string
    deltaDown: string
    deltaFlat: string
    previousPeriod: string
  }
}

/** KPI mode summarises the single-bucket response to one scalar. The value
 *  transform applies to both windows so the delta stays consistent. */
function KpiBody({
  data,
  transform,
  formatNumber,
  labels,
  thresholds,
}: KpiBodyProps): React.ReactElement {
  const raw = sumAll(data?.series)
  const rawPrev = sumAll(data?.previous)
  const value = raw == null ? raw : applyTransform(raw, transform)
  const prev = rawPrev == null ? rawPrev : applyTransform(rawPrev, transform)
  return (
    <KpiCard
      valueColor={
        thresholds && value != null ? thresholdColor(value, thresholds, thresholds.base) : undefined
      }
      value={value}
      previousValue={prev}
      formatNumber={formatNumber}
      labels={labels}
    />
  )
}

function sumAll(series: ReadonlyArray<TimeSeriesSeries> | undefined): number | null {
  if (!series || series.length === 0) return null
  let total = 0
  for (const s of series) for (const p of s.points) total += p.value
  return total
}

function kpiLabels(t: (key: string) => string): {
  noData: string
  deltaUp: string
  deltaDown: string
  deltaFlat: string
  previousPeriod: string
} {
  return {
    noData: t('chart:noData'),
    deltaUp: t('dashboard:widget.deltaUp'),
    deltaDown: t('dashboard:widget.deltaDown'),
    deltaFlat: t('dashboard:widget.deltaFlat'),
    previousPeriod: t('dashboard:widget.previousPeriod'),
  }
}
