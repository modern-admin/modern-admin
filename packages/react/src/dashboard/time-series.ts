import { subdayMillis, truncateDate, type ChartDef } from '@modern-admin/core'
import type { TimeSeriesSeries, TimeSeriesStep } from '../client.js'

export const shortSteps = ['second', 'minute', '5m', '15m', 'hour'] as const
export type MissingValues = NonNullable<ChartDef['missingValues']>
export interface DisplayPoint {
  date: string
  value: number | null
}

/** Bound the number of plotted buckets before fetching or filling a wide range. */
export function chartStep(
  step: TimeSeriesStep,
  range: { from: string; to: string },
): TimeSeriesStep {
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
    to.getTime() - startOf(from, 'week').getTime() < maxBuckets * 7 * 86_400_000
  )
    return 'week'
  const months =
    (to.getUTCFullYear() - from.getUTCFullYear()) * 12 + to.getUTCMonth() - from.getUTCMonth()
  return months < maxBuckets ? 'month' : 'year'
}

/** Generate a continuous sequence of UTC bucket keys spanning [from, to]. */
export function generateBuckets(fromIso: string, toIso: string, step: TimeSeriesStep): string[] {
  if (step === 'all') return [fromIso.slice(0, 10)]
  const out: string[] = []
  const ms = subdayMillis(step)
  if (ms) {
    const last = Date.parse(toIso) + (toIso.includes('T') ? 0 : 86400000 - 1)
    const first = Math.floor(Date.parse(fromIso) / ms) * ms
    if ((last - first) / ms > 5001) throw new RangeError('Too many chart buckets')
    for (let time = first; time <= last; time += ms) out.push(new Date(time).toISOString())
    return out
  }
  const cur = startOf(new Date(fromIso), step)
  const end = startOf(new Date(toIso), step)
  while (cur.getTime() <= end.getTime()) {
    out.push(ymd(cur))
    advance(cur, step)
  }
  return out
}

export function alignPoints(
  series: TimeSeriesSeries,
  buckets: readonly string[],
  missing: MissingValues,
): DisplayPoint[] {
  const map = new Map(series.points.map((p) => [p.date, p.value]))
  let last: number | null = null
  return buckets.map((date) => {
    const value = map.get(date)
    if (value != null) last = value
    return { date, value: value ?? (missing === 'zero' ? 0 : missing === 'previous' ? last : null) }
  })
}

export function fillTimeSeries(
  series: TimeSeriesSeries[],
  from: string,
  to: string,
  step: TimeSeriesStep,
  missing: MissingValues = 'zero',
) {
  const buckets = generateBuckets(from, to, step)
  return series.map((s) => ({ key: s.key, points: alignPoints(s, buckets, missing) }))
}

/**
 * X-axis tick formatter — short label format depending on bucket size.
 * day/week → DD.MM, month → MM.YYYY, year → YYYY.
 */
export function makeTickFormatter(step: TimeSeriesStep, locale = 'en-US'): (iso: string) => string {
  if (subdayMillis(step)) {
    const time = new Intl.DateTimeFormat(locale, {
      timeZone: 'UTC',
      hourCycle: 'h23',
      hour: '2-digit',
      minute: '2-digit',
      ...(step === 'second' ? { second: '2-digit' } : {}),
      ...(step === 'hour' ? { day: '2-digit', month: '2-digit' } : {}),
    })
    return (iso) => time.format(new Date(iso))
  }
  const dayMonth = new Intl.DateTimeFormat(locale, {
    timeZone: 'UTC',
    day: '2-digit',
    month: '2-digit',
  })
  const monthYear = new Intl.DateTimeFormat(locale, {
    timeZone: 'UTC',
    month: '2-digit',
    year: 'numeric',
  })
  const year = new Intl.DateTimeFormat(locale, { timeZone: 'UTC', year: 'numeric' })
  return (iso: string): string => {
    const d = new Date(iso)
    if (step === 'year') return year.format(d)
    if (step === 'month') return monthYear.format(d)
    return dayMonth.format(d)
  }
}

/**
 * Tooltip label formatter — long, human-friendly form. For week buckets
 * we render `Mon DD – Sun DD` (the bucket plus 6 days).
 */
export function makeLabelFormatter(
  step: TimeSeriesStep,
  locale = 'en-US',
): (iso: string) => string {
  if (subdayMillis(step)) {
    const time = new Intl.DateTimeFormat(locale, {
      timeZone: 'UTC',
      dateStyle: 'medium',
      timeStyle: 'medium',
      hourCycle: 'h23',
    })
    return (iso) => time.format(new Date(iso)) + ' UTC'
  }
  const fullDay = new Intl.DateTimeFormat(locale, {
    timeZone: 'UTC',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  })
  const monthYear = new Intl.DateTimeFormat(locale, {
    timeZone: 'UTC',
    month: 'long',
    year: 'numeric',
  })
  const year = new Intl.DateTimeFormat(locale, { timeZone: 'UTC', year: 'numeric' })
  const shortDay = new Intl.DateTimeFormat(locale, {
    timeZone: 'UTC',
    day: '2-digit',
    month: 'short',
  })
  return (iso: string): string => {
    const d = new Date(iso)
    if (step === 'year') return year.format(d)
    if (step === 'month') return monthYear.format(d)
    if (step === 'week') {
      const end = new Date(d)
      end.setUTCDate(end.getUTCDate() + 6)
      return `${shortDay.format(d)} – ${shortDay.format(end)}`
    }
    return fullDay.format(d)
  }
}

// ─── Internals ────────────────────────────────────────────────────────────

function ymd(d: Date): string {
  return d.toISOString().slice(0, 10)
}

function startOf(d: Date, step: TimeSeriesStep): Date {
  return new Date(truncateDate(d, step))
}

function advance(d: Date, step: TimeSeriesStep): void {
  if (step === 'day') d.setUTCDate(d.getUTCDate() + 1)
  else if (step === 'week') d.setUTCDate(d.getUTCDate() + 7)
  else if (step === 'month') d.setUTCMonth(d.getUTCMonth() + 1)
  else if (step === 'year') d.setUTCFullYear(d.getUTCFullYear() + 1)
}
