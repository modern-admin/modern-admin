import { join, raw, sqltag as sql, type Sql } from '@prisma/client/runtime/client'
import {
  groupedTimeSeriesSql,
  rollupRow,
  type RollupQuery,
  type RollupRow,
  epochMillisSql,
  subdayBucketSql,
  subdayMillis,
  isSampleMetric,
  sampleSeriesSql,
  isoDate,
  stringifyKey,
  toNumber,
  type TimeSeriesQuery,
  type TimeSeriesSeries,
} from '@modern-admin/core'
import type { DmmfEnum, DmmfField, DmmfModel, PrismaDialect } from './types.js'

interface Source {
  model: DmmfModel
  enums: readonly DmmfEnum[]
  dialect: PrismaDialect
}

interface Bucket {
  bucket: string
  series_key?: unknown
  is_other?: number | bigint
  value: unknown
}

// Only physical names from the model metadata go through raw(). Values are
// always bound by Prisma, including the time step and the top-N cutoff.
function identifier(name: string, dialect: PrismaDialect): Sql {
  const quote = dialect === 'mysql' ? '`' : '"'
  return raw(quote + name.replaceAll(quote, quote + quote) + quote)
}

function column(field: DmmfField, dialect: PrismaDialect): Sql {
  return identifier(field.dbName ?? field.name, dialect)
}

function scalar(field: DmmfField | undefined): field is DmmfField {
  return (
    !!field &&
    !field.isList &&
    (field.kind === 'enum' ||
      (field.kind === 'scalar' && field.type !== 'Json' && field.type !== 'Bytes'))
  )
}

function enumValues(source: Source, field: DmmfField) {
  return source.enums.find((e) => e.name === field.type)?.values
}

// SQLite Prisma drivers store DateTime as ISO text or Unix milliseconds.
function sqliteDate(col: Sql): Sql {
  return sql`CASE WHEN typeof(${col}) IN ('integer', 'real')
    THEN julianday(${col} / 1000.0, 'unixepoch') ELSE julianday(${col}) END`
}

function dateParam(value: Date, field: DmmfField, dialect: PrismaDialect): Sql {
  if (dialect === 'sqlite') return sql`julianday(${value.toISOString()})`
  if (dialect === 'mysql') return sql`${value}`
  const iso = value.toISOString()
  return field.nativeType?.[0] === 'Timestamptz' ? sql`${iso}::timestamptz` : sql`${iso}::timestamp`
}

function bucketExpr(
  col: Sql,
  field: DmmfField,
  query: TimeSeriesQuery,
  dialect: PrismaDialect,
): Sql {
  const { step } = query
  const ms = subdayMillis(step)
  if (ms) return subdayBucketSql(sql, epochMillisSql(sql, dialect, col), ms)
  if (step === 'all') return sql`CAST(${isoDate(query.from)} AS CHAR(10))`
  if (dialect === 'pg') {
    const utc = field.nativeType?.[0] === 'Timestamptz' ? sql`(${col} AT TIME ZONE 'UTC')` : col
    return sql`to_char(date_trunc(${step}, ${utc}), 'YYYY-MM-DD')`
  }
  const format = step === 'day' ? '%Y-%m-%d' : step === 'month' ? '%Y-%m-01' : '%Y-01-01'
  if (dialect === 'mysql') {
    return step === 'week'
      ? sql`DATE_FORMAT(DATE_SUB(${col}, INTERVAL WEEKDAY(${col}) DAY), '%Y-%m-%d')`
      : sql`DATE_FORMAT(${col}, ${format})`
  }
  return step === 'week'
    ? sql`date(${col}, '-6 days', 'weekday 1')`
    : sql`strftime(${format}, ${col})`
}

// Compile the normalized output of filterToWhere. If any clause needs
// Prisma (relations, lists, etc.), let the delegate handle the whole filter.
function predicate(source: Source, field: DmmfField, condition: unknown): Sql | undefined {
  const { dialect } = source
  let col = column(field, dialect)
  if (field.type === 'DateTime' && dialect === 'sqlite') col = sqliteDate(col)
  const values = field.kind === 'enum' ? enumValues(source, field) : undefined
  if (dialect === 'pg' && (field.kind === 'enum' || field.type === 'String'))
    col = sql`${col}::text`
  const bind = (value: unknown): Sql => {
    if (value instanceof Date) return dateParam(value, field, dialect)
    const mapped = values?.find((v) => v.name === value)?.dbName
    return sql`${mapped ?? value}`
  }
  const ops = (
    condition && typeof condition === 'object' ? condition : { equals: condition }
  ) as Record<string, unknown>
  const insensitive = ops.mode === 'insensitive'
  const like = insensitive ? sql`ILIKE` : sql`LIKE`
  const parts: Sql[] = []
  for (const [op, value] of Object.entries(ops)) {
    switch (op) {
      case 'mode':
        break
      case 'equals':
        if (value == null) parts.push(sql`${col} IS NULL`)
        else
          parts.push(
            insensitive ? sql`LOWER(${col}) = LOWER(${bind(value)})` : sql`${col} = ${bind(value)}`,
          )
        break
      case 'not':
        parts.push(value == null ? sql`${col} IS NOT NULL` : sql`${col} <> ${bind(value)}`)
        break
      case 'in':
      case 'notIn': {
        if (!Array.isArray(value)) return
        if (!value.length) {
          parts.push(op === 'in' ? sql`1 = 0` : sql`1 = 1`)
          break
        }
        const list = value.map((v) => (insensitive ? sql`LOWER(${bind(v)})` : bind(v)))
        parts.push(
          sql`${insensitive ? sql`LOWER(${col})` : col} ${op === 'in' ? sql`IN` : sql`NOT IN`} (${join(list)})`,
        )
        break
      }
      case 'contains':
        parts.push(sql`${col} ${like} ${'%' + value + '%'}`)
        break
      case 'startsWith':
        parts.push(sql`${col} ${like} ${value + '%'}`)
        break
      case 'endsWith':
        parts.push(sql`${col} ${like} ${'%' + value}`)
        break
      case 'gt':
        parts.push(sql`${col} > ${bind(value)}`)
        break
      case 'lt':
        parts.push(sql`${col} < ${bind(value)}`)
        break
      case 'gte':
        parts.push(sql`${col} >= ${bind(value)}`)
        break
      case 'lte':
        parts.push(sql`${col} <= ${bind(value)}`)
        break
      default:
        return
    }
  }
  return parts.length ? join(parts, ' AND ') : undefined
}

function whereSql(source: Source, where: Record<string, unknown>): Sql | undefined {
  const parts: Sql[] = []
  for (const [name, condition] of Object.entries(where)) {
    if ((name === 'AND' || name === 'OR') && Array.isArray(condition)) {
      const nested: Sql[] = []
      for (const entry of condition) {
        const part = whereSql(source, entry)
        if (!part) return
        nested.push(part)
      }
      parts.push(sql`(${join(nested, name === 'AND' ? ' AND ' : ' OR ')})`)
    } else if (name === 'NOT') {
      const part = whereSql(source, condition as Record<string, unknown>)
      if (!part) return
      parts.push(sql`NOT (${part})`)
    } else {
      const field = source.model.fields.find((f) => f.name === name)
      if (!scalar(field)) return
      const part = predicate(source, field, condition)
      if (!part) return
      parts.push(part)
    }
  }
  return parts.length ? join(parts, ' AND ') : sql`1 = 1`
}

function aggregate(metric: TimeSeriesQuery['metric'], col: Sql): Sql {
  switch (metric) {
    case 'count':
      return sql`COUNT(*)`
    case 'sum':
      return sql`SUM(${col})`
    case 'avg':
      return sql`AVG(${col})`
    case 'min':
      return sql`MIN(${col})`
    case 'max':
      return sql`MAX(${col})`
    default:
      throw new Error('Expected a simple aggregate')
  }
}

export function rollupSql(
  source: Source,
  relation: { table: string; schema?: string },
  where: Record<string, unknown>,
  query: RollupQuery,
) {
  const { dialect, model } = source
  const date = model.fields.find((f) => f.name === query.dateField)
  const metric = model.fields.find((f) => f.name === query.field)
  const groups = query.dimensions.map((d) => model.fields.find((f) => f.name === d))
  if (!scalar(date) || date.type !== 'DateTime' || !groups.every(scalar)) return
  if (
    query.field &&
    (!scalar(metric) || !['Int', 'BigInt', 'Float', 'Decimal', 'Boolean'].includes(metric.type))
  )
    return
  const filters = whereSql(source, where)
  if (!filters) return
  const table = identifier(relation.table, dialect)
  const target = relation.schema ? sql`${identifier(relation.schema, dialect)}.${table}` : table
  const col = dialect === 'sqlite' ? sqliteDate(column(date, dialect)) : column(date, dialect)
  const hour = query.grain === 'hour'
  const utc = date.nativeType?.[0] === 'Timestamptz' ? sql`(${col} AT TIME ZONE 'UTC')` : col
  const fmt = hour ? '%Y-%m-%dT%H' : '%Y-%m-%d'
  const bucket =
    dialect === 'pg'
      ? sql`to_char(${utc}, ${hour ? 'YYYY-MM-DD"T"HH24' : 'YYYY-MM-DD'})`
      : dialect === 'mysql'
        ? sql`DATE_FORMAT(${col},${fmt})`
        : sql`strftime(${fmt},${col})`
  const parts = [
    sql`${bucket} AS bucket`,
    ...groups.map((g, i) => sql`${column(g, dialect)} AS ${identifier('d' + i, dialect)}`),
  ]
  const positions = raw(parts.map((_, i) => i + 1).join(', '))
  parts.push(sql`COUNT(*) AS records`)
  if (metric) {
    const rawValue = column(metric, dialect)
    const value =
      metric.type === 'Boolean'
        ? sql`CASE WHEN ${rawValue} IS NULL THEN NULL WHEN ${rawValue} THEN 1 ELSE 0 END`
        : rawValue
    parts.push(
      sql`COUNT(${value}) AS present, SUM(${value}) AS total, MIN(${value}) AS low, MAX(${value}) AS high`,
    )
  }
  const statement = sql`SELECT ${join(parts)} FROM ${target}
    WHERE ${col} >= ${dateParam(query.from, date, dialect)} AND ${col} < ${dateParam(query.until, date, dialect)} AND ${filters}
    GROUP BY ${positions} LIMIT ${query.limit + 1}`
  const decode = (row: Record<string, unknown>): RollupRow =>
    rollupRow(
      row,
      groups.map((g, i) => {
        const value = row['d' + i]
        if (value == null) return null
        if (g.type === 'Boolean') return String(Boolean(Number(value)))
        if (g.kind === 'enum')
          return enumValues(source, g)?.find((v) => v.dbName === value)?.name ?? String(value)
        return String(value)
      }),
    )
  return { statement, decode }
}

export function timeSeriesSql(
  source: Source,
  relation: { table: string; schema?: string },
  where: Record<string, unknown>,
  query: TimeSeriesQuery,
): Sql | undefined {
  const { dialect, model } = source
  const date = model.fields.find((f) => f.name === query.dateField)
  const metric = model.fields.find((f) => f.name === query.field)
  const group = model.fields.find((f) => f.name === query.groupBy)
  if (!scalar(date) || date.type !== 'DateTime') return
  if (
    query.metric !== 'count' &&
    (!scalar(metric) || !['Int', 'BigInt', 'Float', 'Decimal', 'Boolean'].includes(metric.type))
  )
    return
  if (query.groupBy && (!scalar(group) || group.type === 'DateTime')) return
  const filters = whereSql(source, where)
  if (!filters) return
  const table = identifier(relation.table, dialect)
  const qualified = relation.schema ? sql`${identifier(relation.schema, dialect)}.${table}` : table
  const dateCol = dialect === 'sqlite' ? sqliteDate(column(date, dialect)) : column(date, dialect)
  const bucket = bucketExpr(dateCol, date, query, dialect)
  let col = metric ? column(metric, dialect) : sql`1`
  if (metric?.type === 'Boolean')
    col = sql`CASE WHEN ${col} IS NULL THEN NULL WHEN ${col} THEN 1 ELSE 0 END`
  const from = sql`FROM ${qualified}
    WHERE ${dateCol} >= ${dateParam(query.from, date, dialect)}
      AND ${dateCol} <= ${dateParam(query.to, date, dialect)}
      AND ${filters}`
  if (isSampleMetric(query.metric)) {
    const id = model.fields.find((f) => f.isId)
    if (!id) return
    return sampleSeriesSql(
      sql,
      query,
      bucket,
      group ? column(group, dialect) : sql`0`,
      col,
      epochMillisSql(sql, dialect, dateCol),
      column(id, dialect),
      from,
    )
  }
  const value = aggregate(query.metric, col)
  if (!group) {
    return sql`SELECT ${bucket} AS bucket, ${value} AS value
      ${from} GROUP BY 1 ORDER BY 1`
  }

  return groupedTimeSeriesSql(sql, query, bucket, column(group, dialect), value, col, from)
}

export function toSeries(
  source: Source,
  query: TimeSeriesQuery,
  rows: Bucket[],
): TimeSeriesSeries[] {
  const group = source.model.fields.find((f) => f.name === query.groupBy)
  const values = group?.kind === 'enum' ? enumValues(source, group) : undefined
  const series = new Map<string, TimeSeriesSeries>()
  for (const row of rows) {
    if (row.value == null) continue
    let key = '__total__'
    if (group) {
      let rawKey =
        row.series_key == null
          ? null
          : (values?.find((v) => v.dbName === row.series_key)?.name ?? row.series_key)
      if (group.type === 'Boolean' && rawKey != null) rawKey = Boolean(Number(rawKey))
      key = Number(row.is_other) === 1 ? '__other__' : stringifyKey(rawKey)
    }
    const current = series.get(key) ?? { key, points: [] }
    current.points.push({
      date: subdayMillis(query.step) ? new Date(Number(row.bucket)).toISOString() : row.bucket,
      value: toNumber(row.value),
    })
    series.set(key, current)
  }
  return [...series.values()]
}
