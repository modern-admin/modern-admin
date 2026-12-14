import type { TimeSeriesSeries, TimeSeriesStep } from '../client.js'
import { generateBuckets, alignPoints, type MissingValues } from './time-series.js'

/** Prefix marking overlay series produced from the previous window. */
export const PREVIOUS_KEY_PREFIX = '__prev__:'

export interface AlignedPreviousPoint {
  /** Current-window bucket the point is plotted on. */
  date: string
  value: number | null
  /** Real previous-window bucket the value came from (for tooltips). */
  sourceDate?: string
}

export interface AlignedPreviousSeries {
  key: string
  /** Key of the paired current-window series (`__total__`, …). */
  sourceKey: string
  points: AlignedPreviousPoint[]
}

/**
 * Match the adapters' preceding window. Inclusive boundaries are one
 * millisecond apart for rolling windows and one day apart for dates.
 */
export function serverPreviousRangeOf(range: {
  from: string
  to: string
}): { from: string; to: string } | null {
  if (range.from.includes('T')) {
    const f = Date.parse(range.from),
      t = Date.parse(range.to)
    if (!Number.isFinite(f) || !Number.isFinite(t) || t < f) return null
    return { from: new Date(f - (t - f) - 1).toISOString(), to: new Date(f - 1).toISOString() }
  }
  const f = Date.parse(`${range.from}T00:00:00.000Z`)
  const t = Date.parse(`${range.to}T00:00:00.000Z`)
  if (Number.isNaN(f) || Number.isNaN(t) || t < f) return null
  const days = Math.round((t - f) / 86_400_000) + 1
  return {
    from: ymd(new Date(f - days * 86_400_000)),
    to: ymd(new Date(f - 86_400_000)),
  }
}

/**
 * Apply the missing-value policy before aligning the previous series to the
 * current axis. Align from the end when the windows span different numbers
 * of calendar buckets. Keep the original bucket in `sourceDate`.
 */
export function alignPreviousSeries(
  previous: ReadonlyArray<TimeSeriesSeries>,
  prevRange: { from: string; to: string },
  currentBuckets: ReadonlyArray<string>,
  step: TimeSeriesStep,
  missing: MissingValues = 'zero',
): AlignedPreviousSeries[] {
  if (currentBuckets.length === 0) return []
  const prevBuckets = generateBuckets(prevRange.from, prevRange.to, step)
  const offset = currentBuckets.length - prevBuckets.length
  return previous.map((s) => {
    const aligned = alignPoints(s, prevBuckets, missing)
    const points: AlignedPreviousPoint[] = currentBuckets.map((date, i) => {
      const src = prevBuckets[i - offset]
      return src === undefined
        ? { date, value: missing === 'zero' ? 0 : null }
        : { date, value: aligned[i - offset]!.value, sourceDate: src }
    })
    return { key: `${PREVIOUS_KEY_PREFIX}${s.key}`, sourceKey: s.key, points }
  })
}

/** Total across all points of all series (raw, pre-transform values). */
export function sumSeries(series: ReadonlyArray<TimeSeriesSeries> | undefined): number | null {
  if (!series || series.length === 0) return null
  let total = 0
  for (const s of series) for (const p of s.points) total += p.value
  return total
}

export interface PeriodDelta {
  /** Signed percentage, one decimal place (e.g. -81.7). */
  percent: number
  direction: 'up' | 'down' | 'flat'
}

/**
 * Period-over-period delta on raw totals: `(cur − prev) / prev`. Returns
 * null when the previous total is missing or 0 (undefined percentage).
 */
export function computeDelta(current: number | null, previous: number | null): PeriodDelta | null {
  if (current == null || previous == null || previous === 0) return null
  const percent = Math.round(((current - previous) / Math.abs(previous)) * 1000) / 10
  return {
    percent,
    direction: percent > 0 ? 'up' : percent < 0 ? 'down' : 'flat',
  }
}

const ymd = (d: Date): string => d.toISOString().slice(0, 10)
