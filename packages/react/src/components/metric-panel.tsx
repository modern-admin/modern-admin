import type { ReactElement } from 'react'
import { paletteFor, type TimeSeriesChartSeries } from '@modern-admin/ui'
import type { ChartThresholds } from '@modern-admin/core'
import { thresholdColor } from '../dashboard/monitoring.js'
import { useI18n } from '../i18n.js'

interface MetricPanelProps {
  kind: 'stat' | 'gauge' | 'barGauge'
  series: TimeSeriesChartSeries[]
  thresholds?: ChartThresholds
  scale?: { min: number; max: number }
  format: (value: number) => string
  formatDate: (date: string) => string
}

export function MetricPanel({
  kind,
  series,
  scale,
  thresholds,
  format,
  formatDate,
}: MetricPanelProps): ReactElement {
  const { t } = useI18n()
  const palette = paletteFor(series.length)
  const metrics = series.flatMap(({ key, label, color, points }, i) => {
    const last = points.at(-1)
    return last?.value != null
      ? [
          {
            key,
            label,
            color: thresholdColor(last.value, thresholds, color ?? palette[i]!),
            points,
            date: last.date,
            value: last.value,
          },
        ]
      : []
  })
  const first = metrics[0]
  if (!first)
    return (
      <div className="grid h-full place-items-center text-sm text-muted-foreground">
        {t('chart:noData')}
      </div>
    )

  if (kind === 'stat') {
    const { points, value, date, color } = first
    const values = points.flatMap((p) => (p.value == null ? [] : [p.value]))
    const min = Math.min(...values)
    const span = Math.max(...values) - min
    const lines: string[][] = []
    points.forEach(({ value: v }, i) => {
      if (v == null) return
      if (i === 0 || points[i - 1]!.value == null) lines.push([])
      const x = (100 * i) / Math.max(1, points.length - 1)
      lines.at(-1)!.push(`${x},${span ? 96 - (92 * (v - min)) / span : 50}`)
    })
    return (
      <div data-slot="stat" className="flex h-full flex-col gap-1">
        <div
          style={{ color: thresholds ? color : undefined }}
          className="text-3xl font-semibold wrap-anywhere tabular-nums"
        >
          {format(value)}
        </div>
        <div className="text-xs text-muted-foreground">{formatDate(date)}</div>
        {points.length > 1 && (
          <svg
            aria-hidden="true"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="mt-2 min-h-8 w-full flex-1"
            style={{ color }}
          >
            {lines.map((line) => (
              <g key={line[0]}>
                <polygon
                  points={`${line[0]!.split(',')[0]},100 ${line.join(' ')} ${line.at(-1)!.split(',')[0]},100`}
                  fill="currentColor"
                  opacity=".1"
                />
                <polyline
                  points={line.length === 1 ? `${line[0]} ${line[0]}` : line.join(' ')}
                  strokeLinecap="round"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
              </g>
            ))}
          </svg>
        )}
      </div>
    )
  }

  const values = metrics.map((m) => m.value)
  const min = scale?.min ?? (kind === 'gauge' ? 0 : Math.min(0, ...values))
  const max = scale?.max ?? (kind === 'gauge' ? 100 : Math.max(0, ...values))
  const fraction = (value: number): number =>
    max === min ? 0 : Math.min(1, Math.max(0, (value - min) / (max - min)))
  if (kind === 'gauge') {
    const ratio = fraction(first.value)
    const arc = 'M 12 100 A 88 88 0 0 1 188 100'
    return (
      <div
        data-slot="gauge"
        className="flex h-full flex-col items-center justify-center gap-1 tabular-nums"
      >
        <div className="min-h-16 w-full max-w-sm flex-1">
          <svg
            aria-hidden="true"
            viewBox="0 0 200 112"
            className="size-full"
            preserveAspectRatio="xMidYMax meet"
            fill="none"
            strokeWidth="16"
            strokeLinecap="round"
          >
            <path d={arc} className="stroke-muted" />
            {ratio > 0 && (
              <path d={arc} stroke={first.color} pathLength="1" strokeDasharray={`${ratio} 1`} />
            )}
          </svg>
        </div>
        <div className="flex w-full max-w-sm items-baseline justify-between gap-2 text-xs text-muted-foreground">
          <span className="truncate" title={format(min)}>
            {format(min)}
          </span>
          <strong className="min-w-0 text-center text-xl break-all text-foreground">
            {format(first.value)}
          </strong>
          <span className="truncate" title={format(max)}>
            {format(max)}
          </span>
        </div>
      </div>
    )
  }

  const zero = fraction(0)
  return (
    <ul data-slot="bar-gauge" className="flex h-full flex-col gap-4 overflow-y-auto py-1">
      {metrics.map(({ key, label, value, color }) => (
        <li key={key} className="flex flex-col gap-1.5">
          <div className="flex justify-between gap-2 text-sm">
            <span className="truncate" title={label}>
              {label}
            </span>
            <strong className="font-medium tabular-nums">{format(value)}</strong>
          </div>
          <div className="relative h-3 rounded-sm bg-muted">
            <div
              className="absolute h-full rounded-sm"
              style={{
                backgroundColor: color,
                left: `${100 * Math.min(zero, fraction(value))}%`,
                width: `${100 * Math.abs(fraction(value) - zero)}%`,
              }}
            />
          </div>
        </li>
      ))}
    </ul>
  )
}
