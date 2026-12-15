import { isoDate, subdayMillis, truncateDate } from '../adapters/time-series.js'
import { rollingRanges, type AggregationStep, type TimeRange } from './store.js'

/**
 * Resolve an inclusive window anchored to `now`. Rolling presets use ISO
 * instants with millisecond precision. Calendar ranges use UTC dates.
 *
 * `'all'` resolves to a 10-year window ending at `now`, which is wide
 * enough for any realistic admin dataset while keeping the server's
 * date-range constraint satisfied.
 */
export function resolveChartRange(
  range: TimeRange,
  now: Date = new Date(),
): { from: string; to: string } {
  if (range.preset === 'custom') return { from: range.from, to: range.to }
  if (range.preset in rollingRanges) {
    const seconds = rollingRanges[range.preset as keyof typeof rollingRanges]
    return {
      from: new Date(now.getTime() - seconds * 1000 + 1).toISOString(),
      to: now.toISOString(),
    }
  }
  const days =
    range.preset === '7d'
      ? 7
      : range.preset === '30d'
        ? 30
        : range.preset === '90d'
          ? 90
          : range.preset === '1y'
            ? 365
            : 3650 // 'all' → 10 years
  const to = new Date(now)
  const from = new Date(now)
  from.setUTCDate(from.getUTCDate() - days + 1)
  return { from: isoDate(from), to: isoDate(to) }
}

export const shortSteps = ['second', 'minute', '5m', '15m', 'hour'] as const

/** Bound the number of plotted buckets before fetching or filling a wide range. */
export function chartStep(
  step: AggregationStep,
  range: { from: string; to: string },
): AggregationStep {
  if (step === 'all' || step === 'year') return step
  const from = new Date(range.from)
  const to = new Date(range.to)
  const ms = subdayMillis(step)
  if (ms) {
    const end = to.getTime() + (range.to.includes('T') ? 0 : 86400000 - 1)
    for (const candidate of shortSteps) {
      const size = subdayMillis(candidate)!
      if (size >= ms && end - from.getTime() < 360 * size) return candidate
    }
    step = 'day'
  }
  const maxBuckets = 180
  if (step === 'day' && to.getTime() - from.getTime() < maxBuckets * 86_400_000) return 'day'
  if (
    step !== 'month' &&
    to.getTime() - Date.parse(truncateDate(from, 'week')) < maxBuckets * 7 * 86_400_000
  )
    return 'week'
  const months =
    (to.getUTCFullYear() - from.getUTCFullYear()) * 12 + to.getUTCMonth() - from.getUTCMonth()
  return months < maxBuckets ? 'month' : 'year'
}
