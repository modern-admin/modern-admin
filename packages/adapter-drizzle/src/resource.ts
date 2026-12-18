import { AsyncLocalStorage } from 'node:async_hooks'
import {
  and,
  asc,
  count as countFn,
  eq,
  gte,
  ilike,
  inArray,
  isNotNull,
  isNull,
  like,
  lte,
  lt,
  ne,
  or,
  sql,
} from 'drizzle-orm'
import {
  BaseRecord,
  BaseResource,
  RecordNotFoundError,
  ValidationError,
  buildDisplaySql,
  groupedTimeSeriesSql,
  epochMillisSql,
  subdayBucketSql,
  subdayMillis,
  isSampleMetric,
  sampleSeriesSql,
  isoDate,
  previousTimeSeriesWindow,
  stringifyKey,
  toDate,
  toNumber,
  Filter,
  rollupRow,
  type RollupQuery,
  type RollupRow,
  type FindOptions,
  type ParamsType,
  type TimeSeriesQuery,
  type TimeSeriesResult,
  type TimeSeriesSeries,
  type TimeSeriesStep,
} from '@modern-admin/core'
import { DrizzleProperty, extractForeignKeyReferences, findPrimaryColumn } from './property.js'
import { filterToWhere, findOptionsToDrizzle, findTableColumn } from './converters.js'
import type {
  DrizzleClientLike,
  DrizzleColumn,
  DrizzleDialect,
  DrizzleResourceConfig,
  DrizzleTable,
} from './types.js'

interface DrizzleResourceInit extends DrizzleResourceConfig {
  client: DrizzleClientLike
  table: DrizzleTable
  tableKey: string
  dialect: DrizzleDialect
}

/**
 * Ambient transaction context. Module-level (not per-resource) on purpose:
 * inside `transaction(fn)` the callback often touches *other* resources
 * backed by the same Drizzle client (e.g. the junction resource in an m2m
 * diff, every record in a bulk delete) — they must all see the tx client,
 * not the base one. `base` is stored alongside `tx` so a resource bound to
 * a *different* Drizzle client never accidentally picks up a foreign
 * transaction: cross-client atomicity is impossible, so it falls back to
 * its own client.
 */
const txStorage = new AsyncLocalStorage<{ base: DrizzleClientLike; tx: DrizzleClientLike }>()

const isInit = (raw: unknown): raw is DrizzleResourceInit =>
  typeof raw === 'object' &&
  raw !== null &&
  'client' in raw &&
  'table' in raw &&
  typeof (raw as { table?: object }).table === 'object'

export class DrizzleResource extends BaseResource {
  public readonly client: DrizzleClientLike
  public readonly table: DrizzleTable
  public readonly tableKey: string
  public readonly dialect: DrizzleDialect
  private readonly _id: string
  private readonly _properties: DrizzleProperty[]
  private readonly idColumn: DrizzleColumn
  private readonly columnKeys = new Map<string, string>()

  constructor(raw: unknown) {
    super()
    if (!isInit(raw)) {
      throw new Error('DrizzleResource requires { client, table, tableKey } config')
    }
    this.client = raw.client
    this.table = raw.table
    this.tableKey = raw.tableKey
    this.dialect = raw.dialect ?? 'pg'
    this._id = raw.id ?? raw.table._?.name ?? raw.tableKey

    const idColumn = findPrimaryColumn(raw.table)
    if (!idColumn) {
      throw new Error(`Drizzle table "${this._id}" has no primary-key column`)
    }
    this.idColumn = idColumn

    const fks = extractForeignKeyReferences(raw.table)
    let position = 1
    this._properties = []
    for (const key of Object.keys(raw.table)) {
      if (key === '_') continue
      const col = raw.table[key] as DrizzleColumn | undefined
      if (!col || typeof col.name !== 'string') continue
      this.columnKeys.set(col.name, key)
      this._properties.push(
        new DrizzleProperty(
          col,
          fks[col.name]?.resourceId ?? null,
          position++,
          fks[col.name]?.fields ?? null,
        ),
      )
    }
  }

  static override isAdapterFor(raw: unknown): boolean {
    return isInit(raw)
  }

  override id(): string {
    return this._id
  }

  override databaseName(): string {
    return this.table._?.name ?? this._id
  }

  override databaseType(): string {
    return 'drizzle'
  }

  override properties(): DrizzleProperty[] {
    return this._properties
  }

  override property(path: string): DrizzleProperty | null {
    return this._properties.find((p) => p.path() === path) ?? null
  }

  override supportsTenantIsolation(field: string): boolean {
    const column = findTableColumn(this.table, field)
    return (
      column?.name === field &&
      column.dataType === 'string' &&
      column.notNull === true &&
      column.primary !== true
    )
  }

  override supportsRecordLifecycle(field: string, kind: 'version' | 'archive'): boolean {
    const column = findTableColumn(this.table, field)
    return Boolean(
      column &&
      column.primary !== true &&
      (kind === 'version'
        ? column.dataType === 'string'
        : column.notNull !== true && this.property(field)?.type() === 'datetime'),
    )
  }

  private scopedWhere(where: unknown): unknown {
    const owner = this.ownerPredicate()
    const archive = this.archivePredicate()
    if (!owner && !archive) return where
    const ownerColumn = owner && findTableColumn(this.table, owner.field)
    const archiveColumn = archive && findTableColumn(this.table, archive.field)
    return and(
      where as never,
      owner ? eq(ownerColumn as never, owner.tenantId as never) : undefined,
      archive
        ? archive.archived
          ? isNotNull(archiveColumn as never)
          : isNull(archiveColumn as never)
        : undefined,
    )
  }

  /** Active client: the ambient transaction client when inside `transaction(fn)`. */
  private db(): DrizzleClientLike {
    const store = txStorage.getStore()
    return store && store.base === this.client ? store.tx : this.client
  }

  private castId(id: string | number): unknown {
    if (typeof id === 'number') return id
    // BigInt ids must round-trip through BigInt — Number() silently loses
    // precision above 2^53, so the lookup would target a neighbouring id.
    if (this.idColumn.dataType === 'bigint') {
      try {
        return BigInt(id)
      } catch {
        return id
      }
    }
    if (this.idColumn.dataType === 'number') {
      const n = Number(id)
      return Number.isFinite(n) ? n : id
    }
    return id
  }

  /** Drop unknown keys so we never write to columns that don't exist. */
  private writableData(params: ParamsType): Record<string, unknown> {
    const out: Record<string, unknown> = {}
    for (const [path, key] of this.columnKeys) {
      if (Object.hasOwn(params, path)) out[key] = params[path]
    }
    return out
  }

  /** Drizzle returns schema keys; core properties use physical column paths. */
  private recordParams(row: ParamsType): ParamsType {
    const params: ParamsType = {}
    for (const [path, key] of this.columnKeys) {
      if (Object.hasOwn(row, key)) params[path] = row[key]
      else if (Object.hasOwn(row, path)) params[path] = row[path]
    }
    return params
  }

  override async distinct(
    field: string,
    options?: { limit?: number; search?: string },
  ): Promise<string[]> {
    const column = findTableColumn(this.table, field)
    if (!column) return []
    const prop = this.property(field)
    if (!prop || prop.type() !== 'string') return []

    const limit = options?.limit ?? 100
    const conds: unknown[] = [isNotNull(column as never), ne(column as never, '' as never)]
    if (options?.search) {
      const op = (column as DrizzleColumn).columnType?.startsWith('Pg') ? ilike : like
      conds.push(op(column as never, `%${options.search}%` as never))
    }
    const where = and(...(conds as never[]))

    // Use select + groupBy for DISTINCT — avoids requiring selectDistinct
    // on the client interface while producing the same SQL result.
    const rows = (await this.db()
      .select({ value: column })
      .from(this.table)
      .where(this.scopedWhere(where))
      .groupBy(column as never)
      .orderBy(asc(column as never))
      .limit(limit)) as Array<{ value: unknown }>

    return rows.map((r) => r.value).filter((v): v is string => typeof v === 'string')
  }

  override async count(filter: Filter): Promise<number> {
    const where = this.scopedWhere(filterToWhere(filter, this.table))
    let qb = this.db().select({ value: countFn() }).from(this.table)
    if (where !== undefined) qb = qb.where(where)
    const rows = (await qb) as Array<{ value: number | string }>
    const v = rows[0]?.value ?? 0
    return typeof v === 'number' ? v : Number(v)
  }

  override async find(filter: Filter, options: FindOptions): Promise<BaseRecord[]> {
    const where = this.scopedWhere(filterToWhere(filter, this.table))
    const { limit, offset, orderBy } = findOptionsToDrizzle(options, this.table)
    let qb = this.db().select().from(this.table)
    if (where !== undefined) qb = qb.where(where)
    if (orderBy !== undefined) {
      const tie = options.sort?.tieBreaker
        ? findTableColumn(this.table, options.sort.tieBreaker)
        : undefined
      qb = tie ? qb.orderBy(orderBy, asc(tie as never)) : qb.orderBy(orderBy)
    }
    if (limit !== undefined) qb = qb.limit(limit)
    if (offset !== undefined) qb = qb.offset(offset)
    const rows = (await qb) as ParamsType[]
    return rows.map((row) => new BaseRecord(this.recordParams(row), this))
  }

  override async search(
    query: string,
    fields: string[],
    options?: { limit?: number },
  ): Promise<BaseRecord[]> {
    const limit = options?.limit ?? 50
    if (!query || fields.length === 0) return []
    // Build per-field substring conditions. Only string-typed columns are
    // valid for `ilike`/`like`; skip the rest defensively so a stray
    // property path can't crash the query.
    const isPg = this.dialect === 'pg'
    const conds: unknown[] = []
    for (const field of fields) {
      const col = findTableColumn(this.table, field)
      if (!col) continue
      const prop = this.property(field)
      if (!prop || prop.type() !== 'string') continue
      const op = isPg ? ilike : like
      conds.push(op(col as never, `%${query}%` as never))
    }
    if (conds.length === 0) return []
    const where = conds.length === 1 ? conds[0] : or(...(conds as never[]))
    const rows = (await this.db()
      .select()
      .from(this.table)
      .where(this.scopedWhere(where))
      .limit(limit)) as ParamsType[]
    return rows.map((row) => new BaseRecord(this.recordParams(row), this))
  }

  override async findOne(id: string): Promise<BaseRecord | null> {
    const rows = (await this.db()
      .select()
      .from(this.table)
      .where(this.scopedWhere(eq(this.idColumn as never, this.castId(id) as never)))
      .limit(1)) as ParamsType[]
    const row = rows[0]
    return row ? new BaseRecord(this.recordParams(row), this) : null
  }

  override async findMany(ids: Array<string | number>): Promise<BaseRecord[]> {
    if (ids.length === 0) return []
    const cast = ids.map((id) => this.castId(id))
    const rows = (await this.db()
      .select()
      .from(this.table)
      .where(this.scopedWhere(inArray(this.idColumn as never, cast as never)))) as ParamsType[]
    return rows.map((row) => new BaseRecord(this.recordParams(row), this))
  }

  override async create(params: ParamsType): Promise<ParamsType> {
    const input = this.tenancy ? await this.tenantWrite(params, true) : params
    const rows = await this.db()
      .insert(this.table)
      .values(this.writableData(this.lifecycleData(input, true)))
      .returning()
    return this.recordParams((rows[0] ?? {}) as ParamsType)
  }

  override async update(id: string, params: ParamsType): Promise<ParamsType> {
    const input = this.tenancy ? await this.tenantWrite(params) : params
    const rows = await this.db()
      .update(this.table)
      .set(this.writableData(this.lifecycleData(input)))
      .where(this.scopedWhere(eq(this.idColumn as never, this.castId(id) as never)))
      .returning()
    if ((this.tenantContext || this.archivePredicate()) && rows.length === 0)
      throw new RecordNotFoundError(id, this.id())
    return this.recordParams((rows[0] ?? {}) as ParamsType)
  }

  override async updateIf(
    id: string,
    params: ParamsType,
    expected: ParamsType,
  ): Promise<ParamsType | null> {
    const input = this.tenancy ? await this.tenantWrite(params) : params
    const data = this.writableData(this.lifecycleData(input))
    const checks = Object.entries(expected).map(([field, value]) => {
      const column = findTableColumn(this.table, field)
      const key = this.columnKeys.get(field)
      if (!column || !key || !Object.hasOwn(data, key)) {
        throw new ValidationError(
          {},
          { type: 'invalid', message: 'A proposed value cannot be saved' },
        )
      }
      return value === null ? isNull(column as never) : eq(column as never, value as never)
    })
    const rows = (await this.db()
      .update(this.table)
      .set(data)
      .where(this.scopedWhere(and(eq(this.idColumn as never, this.castId(id) as never), ...checks)))
      .returning()) as ParamsType[]
    return rows[0] ? this.recordParams(rows[0]) : null
  }

  private async setArchived(id: string, value: Date | null): Promise<ParamsType> {
    this.assertMutationAllowed()
    const rows = await this.db()
      .update(this.table)
      .set(this.writableData(this.archiveData(value)))
      .where(this.scopedWhere(eq(this.idColumn as never, this.castId(id) as never)))
      .returning()
    if (!rows[0]) throw new RecordNotFoundError(id, this.id())
    return this.recordParams(rows[0] as ParamsType)
  }

  override async restore(id: string): Promise<ParamsType> {
    return this.forRecycleBin().setArchived(id, null)
  }

  override async delete(id: string): Promise<void> {
    this.assertMutationAllowed()
    if (this.archivePredicate()) {
      await this.setArchived(id, new Date())
      return
    }
    const command = this.db()
      .delete(this.table)
      .where(this.scopedWhere(eq(this.idColumn as never, this.castId(id) as never)))
    if (this.tenantContext) {
      const rows = await command.returning()
      if (rows.length === 0) throw new RecordNotFoundError(id, this.id())
    } else {
      await command
    }
  }

  override async deleteMany(filter: Filter): Promise<number> {
    this.assertMutationAllowed()
    if (this.archivePredicate()) return super.deleteMany(filter)
    const where = this.scopedWhere(filterToWhere(filter, this.table))
    const builder = this.db().delete(this.table)
    // `returning()` gives an accurate, driver-agnostic deleted-row count on
    // the dialects this adapter targets (Postgres/SQLite), mirroring the
    // `create`/`update` paths above.
    const rows =
      where !== undefined ? await builder.where(where).returning() : await builder.returning()
    return rows.length
  }

  override supportsTimeSeries(): boolean {
    return true
  }

  override async aggregateRollup(query: RollupQuery): Promise<RollupRow[] | undefined> {
    const date = findTableColumn(this.table, query.dateField)
    const metric = query.field ? findTableColumn(this.table, query.field) : undefined
    const groups = query.dimensions.map((d) => findTableColumn(this.table, d))
    if (!date || (query.field && !metric) || groups.some((g) => !g)) return
    const where = and(
      gte(date as never, query.from as never),
      lt(date as never, query.until as never),
      this.scopedWhere(filterToWhere(new Filter(query.filters, this), this.table)) as never,
    )
    const hour = query.grain === 'hour'
    const fmt = hour ? '%Y-%m-%dT%H' : '%Y-%m-%d'
    const utc =
      'withTimezone' in date && date.withTimezone ? sql`(${date} AT TIME ZONE 'UTC')` : sql`${date}`
    const bucket =
      this.dialect === 'pg'
        ? sql`to_char(${utc}, ${hour ? 'YYYY-MM-DD"T"HH24' : 'YYYY-MM-DD'})`
        : this.dialect === 'mysql'
          ? sql`DATE_FORMAT(${date},${fmt})`
          : sql`strftime(${fmt},${sqliteDate(date)})`
    const select: Record<string, unknown> = { bucket }
    groups.forEach((g, i) => {
      select['d' + i] = g
    })
    const positions = sql.raw(
      Object.keys(select)
        .map((_, i) => i + 1)
        .join(', '),
    )
    select.records = sql`COUNT(*)`
    if (metric) {
      const value =
        metric.dataType === 'boolean'
          ? sql`CASE WHEN ${metric} IS NULL THEN NULL WHEN ${metric} THEN 1 ELSE 0 END`
          : metric
      Object.assign(select, {
        present: sql`COUNT(${metric})`,
        total: sql`SUM(${value})`,
        low: sql`MIN(${value})`,
        high: sql`MAX(${value})`,
      })
    }
    const rows = await this.db()
      .select(select)
      .from(this.table)
      .where(where)
      .groupBy(positions)
      .limit(query.limit + 1)
    return rows.map((row) =>
      rollupRow(
        row,
        groups.map((_, i) => (row['d' + i] == null ? null : String(row['d' + i]))),
      ),
    )
  }

  override async aggregateTimeSeries(
    filter: Filter,
    query: TimeSeriesQuery,
    accessFilter?: Filter,
  ): Promise<TimeSeriesResult> {
    const series = await this.runTimeSeriesQuery(filter, query, accessFilter)
    let previous: TimeSeriesSeries[] | undefined
    if (query.comparePrevious) {
      previous = (
        await this.runTimeSeriesQuery(filter, previousTimeSeriesWindow(query), accessFilter)
      ).series
    }
    return {
      series: series.series,
      ...(previous ? { previous } : {}),
      ...(!isSampleMetric(query.metric) && !subdayMillis(query.step) ? { sql: series.sql } : {}),
    }
  }

  private async runTimeSeriesQuery(
    filter: Filter,
    query: TimeSeriesQuery,
    accessFilter?: Filter,
  ): Promise<{ series: TimeSeriesSeries[]; sql: string }> {
    const dateCol = findTableColumn(this.table, query.dateField)
    if (!dateCol) {
      throw new Error(
        `aggregateTimeSeries: dateField "${query.dateField}" not found on resource "${this._id}"`,
      )
    }
    let fieldCol: DrizzleColumn | undefined
    if (query.metric !== 'count') {
      if (!query.field) {
        throw new Error(`aggregateTimeSeries: metric "${query.metric}" requires "field"`)
      }
      fieldCol = findTableColumn(this.table, query.field)
      if (!fieldCol) {
        throw new Error(`aggregateTimeSeries: field "${query.field}" not found`)
      }
    }
    let groupCol: DrizzleColumn | undefined
    if (query.groupBy) {
      groupCol = findTableColumn(this.table, query.groupBy)
      if (!groupCol) {
        throw new Error(`aggregateTimeSeries: groupBy "${query.groupBy}" not found`)
      }
    }

    const bucketSql = bucketExpr(this.dialect, query.step, dateCol)
    let field = fieldCol ? sql`${fieldCol}` : sql`1`
    if (fieldCol?.dataType === 'boolean')
      field = sql`CASE WHEN ${field} IS NULL THEN NULL WHEN ${field} THEN 1 ELSE 0 END`
    const metricSql = metricExpr(query.metric, field)

    // WHERE = date range + user filters.
    const conds: unknown[] = [
      gte(dateCol as never, query.from as never),
      lte(dateCol as never, query.to as never),
    ]
    const request = filterToWhere(filter, this.table)
    const filterWhere = this.scopedWhere(
      accessFilter
        ? and(request as never, filterToWhere(accessFilter, this.table) as never)
        : request,
    )
    if (filterWhere !== undefined) conds.push(filterWhere)
    const where = conds.length === 1 ? conds[0] : and(...(conds as never[]))

    let rows: Record<string, unknown>[]
    if (groupCol || isSampleMetric(query.metric)) {
      const bucket =
        query.step === 'all' ? sql`CAST(${isoDate(query.from)} AS CHAR(10))` : bucketSql
      const from = sql`FROM ${this.table} WHERE ${where}`
      const grouped = isSampleMetric(query.metric)
        ? sampleSeriesSql(
            sql,
            query,
            bucket,
            groupCol ? sql`${groupCol}` : sql`0`,
            field,
            epochMillisSql(sql, this.dialect, dateExpr(this.dialect, dateCol)),
            sql`${this.idColumn}`,
            from,
          )
        : groupedTimeSeriesSql(sql, query, bucket, sql`${groupCol}`, metricSql, field, from)
      rows = await this.db()
        .select({
          bucket: sql`bucket`,
          // A raw CTE alias loses the column decoder used by ordinary selects and rollups.
          series_key: groupCol?.mapFromDriverValue
            ? sql`series_key`.mapWith(groupCol.mapFromDriverValue.bind(groupCol))
            : sql`series_key`,
          is_other: sql`is_other`,
          value: sql`value`,
        })
        .from(sql`(${grouped}) AS chart` as unknown as DrizzleTable)
    } else {
      const select =
        query.step === 'all' ? { value: metricSql } : { bucket: bucketSql, value: metricSql }
      let qb = this.db().select(select).from(this.table).where(where)
      // Reusing the expression creates a different bind parameter for the
      // step in PostgreSQL, so reference the selected bucket by position.
      if (query.step !== 'all') qb = qb.groupBy(sql`1`).orderBy(sql`1`)
      rows = await qb
    }

    // Bucket → series_key → numeric value.
    const fromIso = isoDate(query.from)
    const seriesMap = new Map<string, Map<string, number>>()
    for (const row of rows) {
      // A bucket whose rows are all NULL aggregates to a NULL value (SUM/AVG/
      // MIN/MAX). The Prisma adapter emits no point for such buckets — skip
      // the row so both adapters agree. COUNT(*) is never NULL.
      if (row.value == null) continue
      const seriesKey =
        Number(row.is_other) === 1
          ? '__other__'
          : groupCol
            ? stringifyKey(row.series_key)
            : '__total__'
      let bucketKey: string
      if (query.step === 'all') {
        bucketKey = fromIso
      } else {
        const subday = subdayMillis(query.step)
        const bucketDate = subday ? new Date(Number(row.bucket)) : toDate(row.bucket)
        // isoDate() throws on Invalid Date — drop the row instead of 500ing.
        if (Number.isNaN(bucketDate.getTime())) continue
        bucketKey = subday ? bucketDate.toISOString() : isoDate(bucketDate)
      }
      const num = toNumber(row.value)
      let inner = seriesMap.get(seriesKey)
      if (!inner) {
        inner = new Map()
        seriesMap.set(seriesKey, inner)
      }
      inner.set(bucketKey, num)
    }

    const seriesOut: TimeSeriesSeries[] = []
    for (const [key, inner] of seriesMap) {
      const points = Array.from(inner.entries())
        .map(([date, value]) => ({ date, value }))
        .sort((a, b) => a.date.localeCompare(b.date))
      seriesOut.push({ key, points })
    }

    return {
      series: seriesOut,
      sql: buildDisplaySql(this.dialect, this.databaseName(), query, filter),
    }
  }

  override async transaction<T>(fn: () => Promise<T>): Promise<T> {
    const active = txStorage.getStore()
    // Already inside a transaction on this client — join it.
    if (active && active.base === this.client) return fn()
    if (typeof this.client.transaction !== 'function') return fn()
    return this.client.transaction((tx) => txStorage.run({ base: this.client, tx }, fn))
  }
}

// ─── Time-series helpers ─────────────────────────────────────────────────

function dateExpr(dialect: DrizzleDialect, dateCol: DrizzleColumn) {
  if (dialect !== 'sqlite') return sql`${dateCol}`
  return dateCol.columnType === 'SQLiteTimestamp' ? sqliteDate(dateCol) : sql`julianday(${dateCol})`
}

function sqliteDate(dateCol: DrizzleColumn) {
  // Drizzle's SQLite timestamp modes persist epoch seconds or milliseconds.
  let date = sql`${dateCol}`
  if (dateCol.columnType === 'SQLiteTimestamp') {
    const seconds =
      'mode' in dateCol && dateCol.mode === 'timestamp_ms' ? sql`${dateCol} / 1000.0` : date
    date = sql`julianday(${seconds}, 'unixepoch')`
  }
  return date
}

const bucketExpr = (dialect: DrizzleDialect, step: TimeSeriesStep, dateCol: DrizzleColumn) => {
  const ms = subdayMillis(step)
  if (ms) return subdayBucketSql(sql, epochMillisSql(sql, dialect, dateExpr(dialect, dateCol)), ms)
  if (step === 'all') return sql`MIN(${dateCol})`
  if (dialect === 'pg') {
    return sql`DATE_TRUNC(${step}, ${dateCol})`
  }
  // Week buckets must land on the ISO Monday as a plain `YYYY-MM-DD` date —
  // the canonical bucket-key format shared with pg DATE_TRUNC and the Prisma
  // adapter's truncateDate(). Week-label formats ('%x-W%v', '%Y-W%W') are not
  // parseable dates and would break the bucket-key mapping below.
  if (dialect === 'mysql') {
    if (step === 'week') {
      // WEEKDAY() is 0-based on Monday.
      return sql`DATE(DATE_SUB(${dateCol}, INTERVAL WEEKDAY(${dateCol}) DAY))`
    }
    const fmt = step === 'day' ? '%Y-%m-%d' : step === 'month' ? '%Y-%m-01' : '%Y-01-01'
    return sql`DATE_FORMAT(${dateCol}, ${fmt})`
  }
  const date = sqliteDate(dateCol)
  if (step === 'week') return sql`date(${date}, '-6 days', 'weekday 1')`
  const fmt = step === 'day' ? '%Y-%m-%d' : step === 'month' ? '%Y-%m-01' : '%Y-01-01'
  return sql`STRFTIME(${fmt}, ${date})`
}

const metricExpr = (op: TimeSeriesQuery['metric'], fieldCol: ReturnType<typeof sql>) => {
  if (op === 'count') return sql`COUNT(*)`
  if (!fieldCol) {
    throw new Error(`metric "${op}" requires field`)
  }
  switch (op) {
    case 'sum':
      return sql`SUM(${fieldCol})`
    case 'avg':
      return sql`AVG(${fieldCol})`
    case 'min':
      return sql`MIN(${fieldCol})`
    case 'max':
      return sql`MAX(${fieldCol})`
    default:
      return fieldCol
  }
}
