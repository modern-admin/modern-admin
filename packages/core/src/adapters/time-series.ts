// Shared time-series helpers for ORM adapters.

import type { Filter } from '../filter/filter.js'
import type { TimeSeriesQuery, TimeSeriesStep } from './types.js'

/** SQL dialects the adapters target. Matches each adapter's own dialect union. */
export type SqlDialect = 'pg' | 'mysql' | 'sqlite'

/** Default batch ceiling for adapters that need to read individual rows. */
export const DEFAULT_TIME_SERIES_ROW_CAP = 100_000

/** Both bounds are inclusive. Keep the adjacent comparison window disjoint. */
export const previousTimeSeriesWindow = (query: TimeSeriesQuery): TimeSeriesQuery => {
  const end = query.from.getTime() - 1
  const span = query.to.getTime() - query.from.getTime()
  return { ...query, from: new Date(end - span), to: new Date(end) }
}

/** `YYYY-MM-DD` slice of an ISO timestamp — the canonical bucket-key format. */
export const isoDate = (d: Date): string => d.toISOString().slice(0, 10)

/** Best-effort coercion of a DB value to a `Date`. */
export const toDate = (v: unknown): Date => {
  if (v instanceof Date) return v
  if (typeof v === 'string' || typeof v === 'number') return new Date(v)
  return new Date(String(v))
}

/** Best-effort coercion of a DB value to a finite number (0 on failure). */
export const toNumber = (v: unknown): number => {
  if (typeof v === 'number') return v
  if (v == null) return 0
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}

/** Stable string key for a group-by value, with sentinels for null. */
export const stringifyKey = (v: unknown): string => {
  if (v == null) return '__null__'
  if (typeof v === 'string') return v
  return String(v)
}

/** Sum the numeric values of a `Map`. */
export const sumValues = (m: Map<string, number>): number => {
  let s = 0
  for (const v of m.values()) s += v
  return s
}

/** Sub-day buckets are aligned to the Unix epoch, in UTC. */
export function subdayMillis(step: TimeSeriesStep): number | undefined {
  switch (step) {
    case 'second':
      return 1000
    case 'minute':
      return 60000
    case '5m':
      return 300000
    case '15m':
      return 900000
    case 'hour':
      return 3600000
    default:
      return undefined
  }
}

type Tag<F> = (strings: TemplateStringsArray, ...params: (F | number)[]) => F

/** Adapters normalize SQLite timestamps to Julian days before calling this. */
export function epochMillisSql<F>(sql: Tag<F>, dialect: SqlDialect, column: F): F {
  if (dialect === 'sqlite') return sql`ROUND((${column} - 2440587.5) * 86400000)`
  if (dialect === 'mysql')
    return sql`TIMESTAMPDIFF(MICROSECOND, '1970-01-01 00:00:00', ${column}) / 1000.0`
  return sql`EXTRACT(EPOCH FROM ${column}) * 1000`
}

export function subdayBucketSql<F>(sql: Tag<F>, epoch: F, ms: number): F {
  return sql`FLOOR(${epoch} / (1.0 * ${ms})) * ${ms}`
}

export function isSampleMetric(metric: TimeSeriesQuery['metric']): boolean {
  return ['first', 'last', 'delta', 'rate', 'p95', 'p99'].includes(metric)
}

/**
 * Order observations inside each bucket, then reduce them in the database.
 * Percentiles interpolate between neighboring ranks. Timestamp ties use the
 * resource primary key. Do not mix unrelated devices into a fictitious
 * "other" device for non-additive measurements.
 */
export function sampleSeriesSql<F>(
  sql: Tag<F>,
  query: TimeSeriesQuery,
  bucket: F,
  group: F,
  field: F,
  epoch: F,
  id: F,
  from: F,
): F {
  const { metric } = query
  const percentile = metric === 'p95' || metric === 'p99'
  const order = percentile ? sql`reading` : sql`observed_ms, sample_id`
  const first = sql`MAX(CASE WHEN seq = 1 THEN reading END)`
  const last = sql`MAX(CASE WHEN seq = n THEN reading END)`
  const delta = sql`(1.0 * ${last} - ${first})`
  const distance = sql`ABS(1.0 * seq - 1 - (n - 1) * ${metric === 'p95' ? 95 : 99} / 100.0)`
  const value = percentile
    ? sql`SUM(CASE WHEN ${distance} < 1 THEN reading * (1 - ${distance}) ELSE 0 END)`
    : metric === 'first'
      ? first
      : metric === 'last'
        ? last
        : metric === 'rate'
          ? sql`1000.0 * ${delta} / NULLIF(MAX(observed_ms) - MIN(observed_ms), 0)`
          : sql`CASE WHEN MAX(n) >= 2 THEN ${delta} END`
  return sql`WITH samples AS (
    SELECT ${bucket} AS bucket, ${group} AS series_key, ${field} AS reading,
      ${epoch} AS observed_ms, ${id} AS sample_id ${from}
  ), numbered AS (
    SELECT *, ROW_NUMBER() OVER (PARTITION BY bucket, series_key ORDER BY ${order}) AS seq,
      COUNT(*) OVER (PARTITION BY bucket, series_key) AS n
    FROM samples WHERE reading IS NOT NULL
  ), reduced AS (
    SELECT bucket, series_key, ${value} AS value FROM numbered GROUP BY 1, 2
  ), scored AS (
    SELECT *, SUM(value) OVER (PARTITION BY series_key) AS score FROM reduced WHERE value IS NOT NULL
  ), ranked AS (
    SELECT *, DENSE_RANK() OVER (ORDER BY score DESC, series_key) AS series_rank FROM scored
  )
  SELECT bucket, series_key, 0 AS is_other, value FROM ranked
  WHERE series_rank <= ${query.topN ?? 10} ORDER BY bucket, series_key`
}

export const truncateDate = (d: Date, step: TimeSeriesStep): string => {
  const ms = subdayMillis(step)
  if (ms) return new Date(Math.floor(d.getTime() / ms) * ms).toISOString()
  const y = d.getUTCFullYear()
  const m = d.getUTCMonth()
  const day = d.getUTCDate()
  switch (step) {
    case 'day':
      return isoDate(new Date(Date.UTC(y, m, day)))
    case 'week': {
      // ISO week: Monday-based.
      const dow = (d.getUTCDay() + 6) % 7 // 0 = Mon
      const monday = new Date(Date.UTC(y, m, day - dow))
      return isoDate(monday)
    }
    case 'month':
      return isoDate(new Date(Date.UTC(y, m, 1)))
    case 'year':
      return isoDate(new Date(Date.UTC(y, 0, 1)))
    default:
      return isoDate(d)
  }
}

/**
 * Rank series by the sum of their bucket values. Keeping the top N and
 * merging the tail in SQL bounds the result to (N + 1) rows per bucket.
 * The adapter supplies its parameterized SQL tag and dialect-specific
 * fragments. Positions avoid duplicating bound expressions in GROUP BY.
 */
export function groupedTimeSeriesSql<Fragment>(
  sql: (strings: TemplateStringsArray, ...params: (Fragment | number)[]) => Fragment,
  query: TimeSeriesQuery,
  bucket: Fragment,
  group: Fragment,
  value: Fragment,
  field: Fragment,
  from: Fragment,
): Fragment {
  // Averaging averages would give small groups too much weight.
  const weights =
    query.metric === 'avg' ? sql`, SUM(${field}) AS subtotal, COUNT(${field}) AS weight` : sql``
  const merged =
    query.metric === 'avg'
      ? sql`1.0 * SUM(subtotal) / SUM(weight)`
      : query.metric === 'min'
        ? sql`MIN(value)`
        : query.metric === 'max'
          ? sql`MAX(value)`
          : sql`SUM(value)`
  return sql`WITH buckets AS (
    SELECT ${bucket} AS bucket, ${group} AS series_key, ${value} AS value ${weights}
    ${from} GROUP BY 1, 2
  ), scored AS (
    SELECT *, SUM(value) OVER (PARTITION BY series_key) AS score
    FROM buckets WHERE value IS NOT NULL
  ), ranked AS (
    SELECT *, DENSE_RANK() OVER (ORDER BY score DESC, series_key) AS position_in_chart
    FROM scored
  )
  SELECT bucket, CASE WHEN position_in_chart <= ${query.topN ?? 10} THEN series_key END AS series_key,
    CASE WHEN position_in_chart > ${query.topN ?? 10} THEN 1 ELSE 0 END AS is_other,
    ${merged} AS value
  FROM ranked GROUP BY 1, 2, 3 ORDER BY 1, 3, 2`
}

// Week is not expressible as a plain format string — both adapters bucket
// weeks to the ISO Monday as `YYYY-MM-DD` (see each adapter's bucket
// expression), so it is special-cased in buildDisplaySql below.
const stepFmt = (step: TimeSeriesStep): string =>
  step === 'day' ? "'%Y-%m-%d'" : step === 'month' ? "'%Y-%m-01'" : "'%Y-01-01'"

/**
 * Build the human-readable SQL string surfaced alongside a time-series result
 * (for the "show SQL" affordance). This is display-only — never executed — so
 * both adapters render the same dialect-appropriate query text.
 */
export const buildDisplaySql = (
  dialect: SqlDialect,
  tableName: string,
  query: TimeSeriesQuery,
  filter: Filter,
): string => {
  const ident = (s: string) => (dialect === 'mysql' ? `\`${s}\`` : `"${s}"`)
  // Render a value as a SQL string literal, escaping embedded single quotes by
  // doubling them (SQL standard). Display-only, but this keeps the surfaced
  // query valid and safe to copy-paste.
  const lit = (v: unknown) => `'${String(v).replace(/'/g, "''")}'`
  const t = ident(tableName)
  const dateCol = ident(query.dateField)
  const bucket =
    query.step === 'all'
      ? `MIN(${dateCol})`
      : dialect === 'pg'
        ? `DATE_TRUNC('${query.step}', ${dateCol})`
        : dialect === 'mysql'
          ? query.step === 'week'
            ? `DATE(DATE_SUB(${dateCol}, INTERVAL WEEKDAY(${dateCol}) DAY))`
            : `DATE_FORMAT(${dateCol}, ${stepFmt(query.step)})`
          : query.step === 'week'
            ? `DATE(${dateCol}, '-' || ((CAST(STRFTIME('%w', ${dateCol}) AS INTEGER) + 6) % 7) || ' days')`
            : `STRFTIME(${stepFmt(query.step)}, ${dateCol})`
  const metric =
    query.metric === 'count'
      ? 'COUNT(*)'
      : `${query.metric.toUpperCase()}(${ident(query.field as string)})`
  const cols: string[] = []
  if (query.step !== 'all') cols.push(`${bucket} AS bucket`)
  cols.push(`${metric} AS value`)
  if (query.groupBy) cols.push(`${ident(query.groupBy)} AS series_key`)
  const where: string[] = [
    `${dateCol} >= ${lit(query.from.toISOString())}`,
    `${dateCol} <= ${lit(query.to.toISOString())}`,
  ]
  filter.reduce<null>((_, el) => {
    where.push(`${ident(el.path)} = ${lit(el.value)}`)
    return null
  }, null)
  const groupBy: string[] = []
  if (query.step !== 'all') groupBy.push('bucket')
  if (query.groupBy) groupBy.push('series_key')
  const lines = [`SELECT ${cols.join(', ')}`, `FROM ${t}`, `WHERE ${where.join(' AND ')}`]
  if (groupBy.length) lines.push(`GROUP BY ${groupBy.join(', ')}`)
  if (query.step !== 'all') lines.push('ORDER BY bucket ASC')
  return lines.join('\n')
}
