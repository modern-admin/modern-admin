import * as React from 'react'
import {
  Badge,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
  cn,
  paletteFor,
  type TimeSeriesChartSeries,
} from '@modern-admin/ui'
import type { ChartThresholds } from '@modern-admin/core'
import { historyColors, stateSegments, thresholdColor } from '../dashboard/monitoring.js'
import { makeValueFormatter } from '../dashboard/value-format.js'
import { useI18n } from '../i18n.js'

interface Props {
  kind: 'statusHistory' | 'stateTimeline' | 'heatmap'
  series: TimeSeriesChartSeries[]
  booleanChecks?: boolean
  thresholds?: ChartThresholds
  format: (value: number) => string
  tick: (date: string) => string
  label: (date: string) => string
  range: { from: string; to: string }
}

export function HistoryPanel({
  kind,
  booleanChecks,
  series,
  thresholds,
  format,
  tick,
  label,
  range,
}: Props): React.ReactElement {
  const { t, locale } = useI18n()
  const heat = kind === 'heatmap'
  const timeline = kind === 'stateTimeline'
  const colors = thresholds ?? (heat ? undefined : historyColors)
  const rows = heat ? series : series.filter((s) => s.key !== '__other__')
  const dates = rows[0]?.points.map((point) => point.date) ?? []
  const values = rows.flatMap((s) =>
    s.points.flatMap((point) => (point.value == null ? [] : [point.value])),
  )
  if (!dates.length || !values.length)
    return (
      <div className="grid h-full place-items-center text-sm text-muted-foreground">
        {t('chart:noData')}
      </div>
    )
  const min = Math.min(...values),
    max = Math.max(...values)
  const duration = makeValueFormatter({ style: 'duration' }, locale)
  const to = Date.parse(range.to) + (range.to.includes('T') ? 1 : 86400000)
  const accent = rows[0]?.color ?? paletteFor(1)[0]!
  const colorFor = (v: number) =>
    thresholdColor(
      v,
      colors,
      `color-mix(in srgb, ${accent} ${max === min ? 85 : 12 + (88 * (v - min)) / (max - min)}%, transparent)`,
    )
  const from = Date.parse(range.from)
  const times = [...dates.map((d) => Math.max(from, Date.parse(d))), to]
  const labels = dates.map((d, i) => label(timeline ? new Date(times[i]!).toISOString() : d))
  const noData = t('dashboard:gap')
  const compact = rows.length > 1
  const binary = !heat && booleanChecks
  const standalone = !heat && !compact && rows[0]?.key === '__total__'
  const display = (value: number | null) =>
    value === null
      ? noData
      : binary && (value === 0 || value === 1)
        ? t(value ? 'dashboard:probeUp' : 'dashboard:probeDown')
        : format(value)
  const ticks = (
    <div className="flex justify-between gap-1 text-[11px] text-muted-foreground">
      <span>{tick(dates[0]!)}</span>
      {dates.length > 2 && (
        <span className="hidden @sm:inline">{tick(dates[Math.floor(dates.length / 2)]!)}</span>
      )}
      {dates.length > 1 && <span>{tick(dates.at(-1)!)}</span>}
    </div>
  )
  return (
    <HistoryView
      kind={kind}
      legend={
        <>
          {binary && colors?.steps.length === 1 && colors.steps[0]?.from === 1 ? null : colors ? (
            <>
              <span className="flex items-center gap-1">
                <span className="size-2.5 rounded-sm" style={{ background: colors.base }} />
                &lt; {format(colors.steps[0]!.from)}
              </span>
              {colors.steps.map((s) => (
                <span key={s.from} className="flex items-center gap-1">
                  <span className="size-2.5 rounded-sm" style={{ background: s.color }} />≥{' '}
                  {format(s.from)}
                </span>
              ))}
            </>
          ) : (
            <>
              {format(min)}
              <span
                className="h-2 w-24 rounded-sm"
                style={{
                  background: `linear-gradient(to right,${colorFor(min)},${colorFor(max)})`,
                }}
              />
              {format(max)}
            </>
          )}
          {(heat || values.length < rows.length * dates.length) && (
            <span className="ml-auto flex items-center gap-1 text-muted-foreground">
              <span className="size-2.5 rounded-sm bg-muted-foreground/30" />
              {noData}
            </span>
          )}
        </>
      }
    >
      <div
        className={cn(
          'flex min-h-0 flex-col overflow-y-auto',
          heat ? 'flex-1 gap-1.5' : 'my-auto gap-3',
        )}
      >
        {rows.map((row) => {
          const cells = stateSegments(row.points, timeline, colorFor)
          const latest = row.points.at(-1)?.value ?? null
          const color = latest === null ? undefined : colorFor(latest)
          return (
            <div
              key={row.key}
              className={cn(
                'flex flex-col gap-1',
                heat ? 'min-h-9 flex-1' : 'shrink-0',
                standalone && '@md:grid @md:grid-cols-[minmax(0,1fr)_auto] @md:gap-x-6',
              )}
            >
              <div
                className={cn(
                  'flex items-center justify-between gap-2',
                  standalone && '@md:col-start-2 @md:row-start-1',
                )}
              >
                {!standalone && (
                  <span className="truncate font-medium" title={row.label}>
                    {row.label}
                  </span>
                )}
                {!heat && (
                  <Badge
                    variant="secondary"
                    className={cn('max-w-full gap-1.5', standalone && 'mx-auto')}
                    style={
                      color
                        ? { backgroundColor: `color-mix(in srgb, ${color} 16%, transparent)` }
                        : undefined
                    }
                  >
                    <span
                      className="size-2 shrink-0 rounded-full bg-muted-foreground/30"
                      style={{ backgroundColor: color }}
                    />
                    <span className="truncate">{display(latest)}</span>
                  </Badge>
                )}
              </div>
              <div
                className={cn(
                  'flex items-center',
                  heat ? 'min-h-4 flex-1 overflow-hidden rounded-sm' : compact ? 'h-6' : 'h-10',
                  standalone && '@md:col-start-1 @md:row-start-1',
                )}
              >
                {cells.map((cell, index) => {
                  const text =
                    cell.low === cell.high
                      ? display(cell.low)
                      : `${format(cell.low!)} – ${format(cell.high!)}`
                  const span = times[cell.end]! - times[cell.start]!
                  const fraction = timeline
                    ? span / (to - from)
                    : (cell.end - cell.start) / dates.length
                  const elapsed = timeline ? duration(span / 1000) : ''
                  const description = [
                    row.label,
                    labels[cell.start],
                    text,
                    ...(timeline ? [elapsed] : []),
                  ].join(' · ')
                  return (
                    <div
                      key={cell.start}
                      role="img"
                      aria-label={description}
                      title={heat ? description : undefined}
                      data-value={text}
                      data-time={labels[cell.start]}
                      data-duration={elapsed}
                      tabIndex={index === 0 ? 0 : -1}
                      className={cn(
                        'group/beat flex min-w-0 items-center justify-center focus-visible:outline-2 focus-visible:-outline-offset-2',
                        heat
                          ? 'h-full hover:outline-2 hover:-outline-offset-2'
                          : 'h-full cursor-pointer rounded-sm',
                        timeline && 'first:rounded-l-full last:rounded-r-full',
                        timeline && (compact ? 'h-2.5' : 'h-3.5'),
                        (heat || timeline) && !cell.color && 'bg-muted-foreground/25',
                        timeline &&
                          'motion-safe:transition-transform hover:scale-y-125 focus-visible:scale-y-125',
                      )}
                      style={{
                        width: `${fraction * 100}%`,
                        backgroundColor: heat || timeline ? cell.color || undefined : undefined,
                      }}
                    >
                      {kind === 'statusHistory' && (
                        <span
                          data-slot="heartbeat"
                          className={cn(
                            'pointer-events-none w-[60%] max-w-2.5 rounded-full bg-muted-foreground/25 motion-safe:transition-transform group-hover/beat:scale-125 group-focus-visible/beat:scale-125',
                            compact ? 'h-4' : 'h-6',
                          )}
                          style={{ backgroundColor: cell.color || undefined }}
                        />
                      )}
                    </div>
                  )
                })}
              </div>
              {standalone && ticks}
            </div>
          )
        })}
      </div>
      {!standalone && ticks}
    </HistoryView>
  )
}

// One floating tooltip per panel keeps large grids inexpensive to navigate.
function HistoryView({
  kind,
  children,
  legend,
}: {
  kind: Props['kind']
  children: React.ReactNode
  legend: React.ReactNode
}) {
  const heat = kind === 'heatmap'
  const [detail, setDetail] = React.useState<{
    value?: string
    time?: string
    duration?: string
    label: string | null
    x: number
    y: number
  }>()
  const hide = () => setDetail(undefined)
  const show = (event: React.SyntheticEvent<HTMLDivElement>) => {
    const cell =
      event.target instanceof Element ? event.target.closest<HTMLElement>('[role=img]') : null
    if (!cell) return hide()
    const bounds = cell.getBoundingClientRect()
    const panel = event.currentTarget.getBoundingClientRect()
    const { value, time, duration } = cell.dataset
    setDetail({
      value,
      time,
      duration,
      label: cell.getAttribute('aria-label'),
      x: bounds.left + bounds.width / 2 - panel.left,
      y: bounds.top - panel.top,
    })
  }
  return (
    <div data-slot={kind} className="flex h-full flex-col gap-2 text-xs tabular-nums">
      <div
        className="relative flex min-h-0 flex-1 flex-col gap-2"
        onPointerOver={show}
        onPointerDown={show}
        onPointerLeave={hide}
        onFocus={show}
        onBlur={hide}
        onScrollCapture={hide}
        onKeyDown={(e) => {
          if (e.key === 'Escape') return hide()
          if (!(e.target instanceof HTMLElement)) return
          const next =
            e.key === 'ArrowRight'
              ? e.target.nextElementSibling
              : e.key === 'ArrowLeft'
                ? e.target.previousElementSibling
                : null
          if (next instanceof HTMLElement && next.getAttribute('role') === 'img') {
            e.preventDefault()
            next.focus()
          }
        }}
      >
        {children}
        {!heat && detail && (
          <TooltipProvider>
            <Tooltip open disableHoverableContent>
              <TooltipTrigger asChild>
                <span
                  aria-hidden
                  className="pointer-events-none absolute size-px"
                  style={{ left: detail.x, top: detail.y }}
                />
              </TooltipTrigger>
              <TooltipContent
                className="pointer-events-none flex flex-col items-center gap-1"
                sideOffset={6}
              >
                <strong>{detail.value}</strong>
                <span>{detail.time}</span>
                {detail.duration && <span>{detail.duration}</span>}
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-2 overflow-x-auto whitespace-nowrap empty:hidden">
        {heat && detail ? <span>{detail.label}</span> : legend}
      </div>
    </div>
  )
}
