import { AsyncLocalStorage } from 'node:async_hooks'
import {
  BaseRecord,
  BaseResource,
  RecordNotFoundError,
  buildDisplaySql,
  isoDate,
  isSampleMetric,
  subdayMillis,
  previousTimeSeriesWindow,
  parseDateValue,
  stringifyKey,
  toNumber,
  truncateDate,
  DEFAULT_TIME_SERIES_ROW_CAP,
  Filter,
  type RollupQuery,
  type RollupRow,
  type FindOptions,
  type ParamsType,
  type TimeSeriesQuery,
  type TimeSeriesResult,
  type TimeSeriesSeries,
  ValidationError,
} from '@modern-admin/core'
import { rollupSql, timeSeriesSql, toSeries } from './time-series-sql.js'
import { PrismaProperty } from './property.js'
import { filterToWhere, findOptionsToPrisma } from './converters.js'
import type {
  DmmfEnum,
  DmmfField,
  DmmfModel,
  PrismaClientLike,
  PrismaDialect,
  PrismaModelDelegate,
  PrismaResourceConfig,
} from './types.js'

const lowerFirst = (s: string): string => (s.length ? s[0]!.toLowerCase() + s.slice(1) : s)

/**
 * Ambient transaction context. Module-level (not per-resource) on purpose:
 * inside `transaction(fn)` the callback often touches *other* resources
 * backed by the same Prisma client (e.g. the junction resource in an m2m
 * diff, every record in a bulk delete) — they must all see the tx client,
 * not the base one. `base` is stored alongside `tx` so a resource bound to
 * a *different* Prisma client never accidentally picks up a foreign
 * transaction: cross-client atomicity is impossible, so it falls back to
 * its own client.
 */
const txStorage = new AsyncLocalStorage<{ base: PrismaClientLike; tx: PrismaClientLike }>()

/**
 * `meta` on a `PrismaClientKnownRequestError`, covering both the legacy Rust
 * engine shape (`target` / `field_name`) and the Prisma 7 driver-adapter one
 * (`driverAdapterError`).
 */
interface PrismaErrorMeta {
  target?: string[]
  field_name?: string
  modelName?: string
  driverAdapterError?: {
    cause?: {
      kind?: string
      constraint?: { fields?: string[]; index?: string; foreignKey?: boolean }
    }
  }
}

const isPrismaResourceConfig = (raw: unknown): raw is PrismaResourceConfig =>
  typeof raw === 'object' &&
  raw !== null &&
  'model' in raw &&
  'client' in raw &&
  typeof (raw as { model?: { fields?: unknown } }).model?.fields === 'object'

const buildForeignKeyReferenceMap = (
  model: DmmfModel,
): Record<
  string,
  { resourceId: string; fields: readonly string[] | null; sourceFields: readonly string[] }
> => {
  const map: ReturnType<typeof buildForeignKeyReferenceMap> = {}
  for (const field of model.fields) {
    if (field.kind !== 'object' || !field.relationFromFields) continue
    for (const fk of field.relationFromFields) {
      map[fk] = {
        resourceId: field.type,
        fields: field.relationToFields ?? null,
        sourceFields: field.relationFromFields,
      }
    }
  }
  return map
}

export class PrismaResource extends BaseResource {
  public readonly model: DmmfModel
  public readonly client: PrismaClientLike
  public readonly enums: readonly DmmfEnum[]
  public readonly clientKey: string
  public readonly dialect: PrismaDialect
  public readonly timeSeriesRowCap: number
  private readonly _properties: PrismaProperty[]
  private readonly idField: DmmfField
  private readonly writableForeignKeys: Set<string>

  constructor(rawConfig: unknown) {
    super()
    if (!isPrismaResourceConfig(rawConfig)) {
      throw new Error('PrismaResource requires { model, client } config')
    }
    const config = rawConfig
    this.model = config.model
    this.client = config.client
    this.enums = config.enums ?? []
    this.clientKey = config.clientKey ?? lowerFirst(config.model.name)
    this.dialect = config.dialect ?? 'pg'
    this.timeSeriesRowCap =
      config.timeSeriesRowCap && config.timeSeriesRowCap > 0
        ? Math.max(1, Math.floor(config.timeSeriesRowCap))
        : DEFAULT_TIME_SERIES_ROW_CAP

    const idField = config.model.fields.find((f) => f.isId)
    if (!idField) {
      throw new Error(`Prisma model "${config.model.name}" has no @id field`)
    }
    this.idField = idField

    const foreignKeyReferences = buildForeignKeyReferenceMap(config.model)
    this.writableForeignKeys = new Set(Object.keys(foreignKeyReferences))
    this._properties = config.model.fields.map(
      (field, index) =>
        new PrismaProperty(
          field,
          this.enums,
          index + 1,
          foreignKeyReferences[field.name]?.resourceId ?? null,
          foreignKeyReferences[field.name]?.fields ?? null,
          foreignKeyReferences[field.name]?.sourceFields ?? null,
        ),
    )
  }

  static override isAdapterFor(raw: unknown): boolean {
    return isPrismaResourceConfig(raw)
  }

  override id(): string {
    return this.model.name
  }

  /**
   * Prisma's `mode: 'insensitive'` is PostgreSQL/MongoDB-only; MySQL and
   * SQLite reject it. Spread this into string clauses so the configured
   * `dialect` is actually honoured instead of producing an invalid query.
   */
  private insensitive(): { mode?: 'insensitive' } {
    return this.dialect === 'pg' ? { mode: 'insensitive' } : {}
  }

  override databaseName(): string {
    return this.model.dbName ?? this.model.name
  }

  override databaseType(): string {
    return 'prisma'
  }

  override properties(): PrismaProperty[] {
    return this._properties
  }

  /** Look up by dotted path; for relations fall back to the FK field. */
  override property(path: string): PrismaProperty | null {
    return this._properties.find((p) => p.path() === path) ?? null
  }

  override supportsTenantIsolation(field: string): boolean {
    return this.model.fields.some(
      (f) =>
        f.name === field &&
        f.kind === 'scalar' &&
        f.type === 'String' &&
        f.isRequired &&
        !f.isList &&
        !f.isId,
    )
  }

  override supportsRecordLifecycle(field: string, kind: 'version' | 'archive'): boolean {
    const column = this.model.fields.find((candidate) => candidate.name === field)
    return Boolean(
      column?.kind === 'scalar' &&
      !column.isId &&
      !column.isList &&
      (kind === 'version'
        ? column.type === 'String'
        : column.type === 'DateTime' && !column.isRequired),
    )
  }

  private scopedWhere(where: Record<string, unknown>): Record<string, unknown> {
    const owner = this.ownerPredicate()
    const archive = this.archivePredicate()
    if (!owner && !archive) return where
    const scope = {
      ...(owner ? { [owner.field]: owner.tenantId } : {}),
      ...(archive ? { [archive.field]: archive.archived ? { not: null } : null } : {}),
    }
    // Preserve conflicting caller predicates. Unique operations keep the id at the top level.
    if (
      (owner && Object.hasOwn(where, owner.field)) ||
      (archive && Object.hasOwn(where, archive.field))
    ) {
      return { AND: [where, scope] }
    }
    return { ...where, ...scope }
  }

  /** Active client: the ambient transaction client when inside `transaction(fn)`. */
  private db(): PrismaClientLike {
    const store = txStorage.getStore()
    return store && store.base === this.client ? store.tx : this.client
  }

  private delegate(): PrismaModelDelegate {
    const delegate = this.db()[this.clientKey] as PrismaModelDelegate | undefined
    if (!delegate) {
      throw new Error(
        `Prisma client has no delegate for model "${this.model.name}" (key "${this.clientKey}")`,
      )
    }
    return delegate
  }

  private idClause(id: string | number): Record<string, unknown> {
    return this.scopedWhere({ [this.idField.name]: this.castId(id) })
  }

  private castId(id: string | number): unknown {
    if (typeof id === 'number') return id
    // BigInt ids must round-trip through BigInt — Number() silently loses
    // precision above 2^53, so the lookup would target a neighbouring id.
    if (this.idField.type === 'BigInt') {
      try {
        return BigInt(id)
      } catch {
        return id
      }
    }
    if (this.idField.type === 'Int') {
      const n = Number(id)
      return Number.isFinite(n) ? n : id
    }
    return id
  }

  /**
   * Strip relations and read-only computed fields; relations need explicit
   * `connect` semantics in Prisma which the action layer should opt into.
   */
  private writableData(params: ParamsType): Record<string, unknown> {
    const out: Record<string, unknown> = {}
    for (const field of this.model.fields) {
      if (field.kind === 'object') continue
      if (field.isReadOnly && !field.isId && !this.writableForeignKeys.has(field.name)) continue
      if (!(field.name in params)) continue
      const raw = params[field.name]
      // Empty string on DateTime / enum columns is meaningless: the form
      // emits `""` when the user clears a control (Select placeholder,
      // legacy DatePicker), and Prisma 7 rejects it with a 500. Coerce to
      // `null` so optional columns are cleared, then let the required+null
      // gate below drop the key on required columns (so the DB @default
      // fires instead of erroring).
      const isEnumLike = field.kind === 'enum'
      const normalised = raw === '' && (field.type === 'DateTime' || isEnumLike) ? null : raw
      // Required (non-nullable) fields must not receive null — Prisma 7 treats
      // that as a validation error.  Omitting the key lets the DB @default fire
      // (e.g. enum defaults) or surfaces a clear "missing required field" error
      // instead of the unhelpful "must not be null" one.
      if (field.isRequired && normalised === null) continue
      // datetime-local inputs produce "YYYY-MM-DDTHH:mm" (no seconds / no tz).
      // Prisma 7 requires a complete ISO-8601 DateTime string, so we round-trip
      // through Date to normalise any partial string.  `parseDateValue` reads
      // an offset-less string as UTC — plain `new Date` would resolve it in the
      // server's timezone, shifting the stored instant by the browser/server
      // gap on every save.  Invalid strings are passed through unchanged so
      // Prisma can surface the validation error.
      if (field.type === 'DateTime' && typeof normalised === 'string' && normalised !== '') {
        const d = parseDateValue(normalised)
        out[field.name] = Number.isNaN(d.getTime()) ? normalised : d.toISOString()
      } else if (typeof normalised === 'string') {
        // Form-encoded payloads (`application/x-www-form-urlencoded`,
        // `multipart/form-data`, HTML `<form>` POSTs) stringify every
        // scalar. Prisma 7 strictly type-checks `Boolean`/`Int`/`Float`/
        // `Decimal`/`BigInt` columns and rejects strings with a generic
        // PrismaClientValidationError → 500. Coerce the common shapes so
        // the same payload that works for JSON also works for form posts.
        out[field.name] = coerceFormScalar(normalised, field.type)
      } else {
        out[field.name] = normalised
      }
    }
    return out
  }

  override async distinct(
    field: string,
    options?: { limit?: number; search?: string },
  ): Promise<string[]> {
    const modelField = this.model.fields.find((f) => f.name === field)
    if (!modelField) return []
    // Only string-like fields make sense for distinct value pickers.
    if (modelField.type !== 'String' && modelField.kind !== 'enum') return []

    const limit = options?.limit ?? 100
    // Prisma 7: `not: null` is only valid for nullable (optional) fields.
    // Never mix `contains` + `not: null` in the same filter object — use AND.
    const isNullable = !modelField.isRequired
    const conditions: Record<string, unknown>[] = []
    if (isNullable) conditions.push({ [field]: { not: null } })
    if (options?.search)
      conditions.push({ [field]: { contains: options.search, ...this.insensitive() } })
    const where: Record<string, unknown> =
      conditions.length === 0 ? {} : conditions.length === 1 ? conditions[0]! : { AND: conditions }

    const rows = (await this.delegate().findMany({
      where: this.scopedWhere(where),
      select: { [field]: true },
      distinct: [field],
      orderBy: { [field]: 'asc' },
      take: limit,
    })) as Array<Record<string, unknown>>

    return rows.map((r) => r[field]).filter((v): v is string => typeof v === 'string' && v !== '')
  }

  override async count(filter: Filter): Promise<number> {
    try {
      return await this.delegate().count({
        where: this.scopedWhere(filterToWhere(filter, this.dialect)),
      })
    } catch (err) {
      throw this.toValidationError(err)
    }
  }

  override async find(filter: Filter, options: FindOptions): Promise<BaseRecord[]> {
    try {
      const { orderBy, ...pagination } = findOptionsToPrisma(options)
      const tie = options.sort?.tieBreaker

      const rows = (await this.delegate().findMany({
        where: this.scopedWhere(filterToWhere(filter, this.dialect)),
        ...pagination,
        ...(orderBy === undefined ? {} : { orderBy: tie ? [orderBy, { [tie]: 'asc' }] : orderBy }),
      })) as ParamsType[]
      return rows.map((row) => new BaseRecord(row, this))
    } catch (err) {
      throw this.toValidationError(err)
    }
  }

  override async search(
    query: string,
    fields: string[],
    options?: { limit?: number },
  ): Promise<BaseRecord[]> {
    const limit = options?.limit ?? 50
    if (!query || fields.length === 0) return []
    // Restrict to String columns — Prisma rejects `contains` on Int/Bool/
    // DateTime with a validation error. Enum + relation fields are also
    // skipped; substring search on them is rarely what callers want.
    const stringFieldNames = new Set(
      this.model.fields
        .filter((f) => f.type === 'String' && f.kind === 'scalar')
        .map((f) => f.name),
    )
    const stringFields = fields.filter((f) => stringFieldNames.has(f))
    if (stringFields.length === 0) return []
    const contains = (field: string): Record<string, unknown> => ({
      [field]: { contains: query, ...this.insensitive() },
    })
    const where =
      stringFields.length === 1 ? contains(stringFields[0]!) : { OR: stringFields.map(contains) }
    try {
      const rows = (await this.delegate().findMany({
        where: this.scopedWhere(where),
        take: limit,
      })) as ParamsType[]
      return rows.map((row) => new BaseRecord(row, this))
    } catch (err) {
      throw this.toValidationError(err)
    }
  }

  override async findOne(id: string): Promise<BaseRecord | null> {
    const row = (await this.delegate().findUnique({
      where: this.idClause(id),
    })) as ParamsType | null
    return row ? new BaseRecord(row, this) : null
  }

  override async findMany(ids: Array<string | number>): Promise<BaseRecord[]> {
    if (ids.length === 0) return []
    const rows = (await this.delegate().findMany({
      where: this.scopedWhere({ [this.idField.name]: { in: ids.map((id) => this.castId(id)) } }),
    })) as ParamsType[]
    return rows.map((row) => new BaseRecord(row, this))
  }

  override async create(params: ParamsType): Promise<ParamsType> {
    try {
      const input = this.tenancy ? await this.tenantWrite(params, true) : params
      return (await this.delegate().create({
        data: this.writableData(this.lifecycleData(input, true)),
      })) as ParamsType
    } catch (err) {
      throw this.toValidationError(err)
    }
  }

  override async update(id: string, params: ParamsType): Promise<ParamsType> {
    try {
      const input = this.tenancy ? await this.tenantWrite(params) : params
      return (await this.delegate().update({
        where: this.idClause(id),
        data: this.writableData(this.lifecycleData(input)),
      })) as ParamsType
    } catch (err) {
      if (this.tenantContext && (err as { code?: string } | null)?.code === 'P2025') {
        throw new RecordNotFoundError(id, this.id())
      }
      throw this.toValidationError(err)
    }
  }

  override async updateIf(
    id: string,
    params: ParamsType,
    expected: ParamsType,
  ): Promise<ParamsType | null> {
    try {
      const input = this.tenancy ? await this.tenantWrite(params) : params
      const data = this.writableData(this.lifecycleData(input))
      if (Object.keys(expected).some((field) => !Object.hasOwn(data, field))) {
        throw new ValidationError(
          {},
          { type: 'invalid', message: 'A proposed value cannot be saved' },
        )
      }
      return (await this.delegate().update({
        where: { ...this.idClause(id), AND: [expected] },
        data,
      })) as ParamsType
    } catch (error) {
      if ((error as { code?: string } | null)?.code === 'P2025') return null
      throw this.toValidationError(error)
    }
  }

  override async delete(id: string): Promise<void> {
    this.assertMutationAllowed()
    try {
      if (this.archivePredicate()) {
        await this.delegate().update({
          where: this.idClause(id),
          data: this.archiveData(new Date()),
        })
      } else {
        await this.delegate().delete({ where: this.idClause(id) })
      }
    } catch (err) {
      if (
        (this.tenantContext || this.archivePredicate()) &&
        (err as { code?: string } | null)?.code === 'P2025'
      ) {
        throw new RecordNotFoundError(id, this.id())
      }
      // Delete-restrict raises P2003 — the single most common way users meet
      // a foreign-key error, so it must surface as a 400 like the rest.
      throw this.toValidationError(err)
    }
  }

  override async restore(id: string): Promise<ParamsType> {
    this.assertMutationAllowed()
    const archived = this.forRecycleBin()
    try {
      return (await archived.delegate().update({
        where: archived.idClause(id),
        data: this.archiveData(null),
      })) as ParamsType
    } catch (error) {
      if ((error as { code?: string })?.code === 'P2025')
        throw new RecordNotFoundError(id, this.id())
      throw this.toValidationError(error)
    }
  }

  override async deleteMany(filter: Filter): Promise<number> {
    this.assertMutationAllowed()
    if (this.archivePredicate()) return super.deleteMany(filter)
    try {
      const { count } = (await this.delegate().deleteMany({
        where: this.scopedWhere(filterToWhere(filter, this.dialect)),
      })) as { count: number }
      return count
    } catch (err) {
      throw this.toValidationError(err)
    }
  }

  override supportsTimeSeries(): boolean {
    return true
  }

  private analyticsRelation() {
    const client = this.db()
    // Raw SQL bypasses model extensions, which can enforce access restrictions.
    if (
      typeof client.$queryRaw !== 'function' ||
      (client._extensions && !client._extensions.isEmpty?.())
    )
      return
    const table = this.model.dbName ?? client[this.clientKey]?.$name ?? this.model.name
    const schema = this.model.schema ?? this.client._engineConfig?.adapter?.options?.schema
    return { table, schema }
  }

  override async aggregateRollup(query: RollupQuery): Promise<RollupRow[] | undefined> {
    const relation = this.analyticsRelation()
    if (!relation) return
    const where = this.scopedWhere(filterToWhere(new Filter(query.filters, this), this.dialect))
    const plan = rollupSql(this, relation, where, query)
    if (!plan) return
    const rows = await this.db().$queryRaw(plan.statement)
    return rows.map(plan.decode)
  }

  override async aggregateTimeSeries(
    filter: Filter,
    query: TimeSeriesQuery,
    accessFilter?: Filter,
  ): Promise<TimeSeriesResult> {
    const request = filterToWhere(filter, this.dialect)
    const where = this.scopedWhere(
      accessFilter ? { AND: [request, filterToWhere(accessFilter, this.dialect)] } : request,
    )
    const series = await this.runTimeSeries(where, query)
    const previous = query.comparePrevious
      ? await this.runTimeSeries(where, previousTimeSeriesWindow(query))
      : undefined
    return {
      series,
      ...(previous ? { previous } : {}),
      ...(!isSampleMetric(query.metric) && !subdayMillis(query.step)
        ? { sql: buildDisplaySql(this.dialect, this.databaseName(), query, filter) }
        : {}),
    }
  }

  private async runTimeSeries(
    where: Record<string, unknown>,
    query: TimeSeriesQuery,
  ): Promise<TimeSeriesSeries[]> {
    const dateField = this.model.fields.find((f) => f.name === query.dateField)
    if (!dateField) {
      throw new Error(
        `aggregateTimeSeries: dateField "${query.dateField}" not found on model "${this.model.name}"`,
      )
    }
    if (query.metric !== 'count') {
      if (!query.field) {
        throw new Error(`aggregateTimeSeries: metric "${query.metric}" requires "field"`)
      }
      const f = this.model.fields.find((x) => x.name === query.field)
      if (!f) throw new Error(`aggregateTimeSeries: field "${query.field}" not found`)
    }
    if (query.groupBy) {
      const f = this.model.fields.find((x) => x.name === query.groupBy)
      if (!f) throw new Error(`aggregateTimeSeries: groupBy "${query.groupBy}" not found`)
    }

    const relation = this.analyticsRelation()
    if (relation) {
      const statement = timeSeriesSql(this, relation, where, query)
      if (statement) return toSeries(this, query, await this.db().$queryRaw(statement))
    }

    type Bucket = {
      sum: number
      count: number
      min: number
      max: number
      firstAt: number
      lastAt: number
      first: number
      last: number
      values?: number[]
    }
    const seriesMap = new Map<string, Map<string, Bucket>>()
    const fromIso = isoDate(query.from)

    for await (const row of this.timeSeriesRows(where, query)) {
      const dateVal = row[query.dateField]
      const date = dateVal instanceof Date ? dateVal : new Date(String(dateVal))
      if (Number.isNaN(date.getTime())) continue
      const bucketKey = query.step === 'all' ? fromIso : truncateDate(date, query.step)
      const seriesKey = query.groupBy ? stringifyKey(row[query.groupBy]) : '__total__'

      // SQL aggregates (SUM/AVG/MIN/MAX) ignore NULL rows — mirror that here
      // so avg/min don't get dragged toward 0 by nulls, matching the
      // SQL-side Drizzle adapter.
      const rawVal = query.metric === 'count' ? 1 : row[query.field as string]
      if (rawVal == null) continue
      const numericVal = query.metric === 'count' ? 1 : toNumber(rawVal)

      let inner = seriesMap.get(seriesKey)
      if (!inner) {
        inner = new Map()
        seriesMap.set(seriesKey, inner)
      }
      const entry = inner.get(bucketKey)
      if (!entry) {
        inner.set(bucketKey, {
          firstAt: date.getTime(),
          lastAt: date.getTime(),
          first: numericVal,
          last: numericVal,
          values: query.metric === 'p95' || query.metric === 'p99' ? [numericVal] : undefined,
          sum: numericVal,
          count: 1,
          min: numericVal,
          max: numericVal,
        })
      } else {
        // The delegate pages by primary key ascending, so the first tie
        // keeps the lowest id and the last tie takes the highest.
        if (date.getTime() < entry.firstAt) {
          entry.firstAt = date.getTime()
          entry.first = numericVal
        }
        if (date.getTime() >= entry.lastAt) {
          entry.lastAt = date.getTime()
          entry.last = numericVal
        }
        entry.values?.push(numericVal)
        entry.sum += numericVal
        entry.count += 1
        if (numericVal < entry.min) entry.min = numericVal
        if (numericVal > entry.max) entry.max = numericVal
      }
    }

    // Reduce per-bucket entry to scalar based on metric.
    const reduce = (e: Bucket): number | null => {
      switch (query.metric) {
        case 'first':
          return e.first
        case 'last':
          return e.last
        case 'delta':
          return e.count < 2 ? null : e.last - e.first
        case 'rate':
          return e.lastAt === e.firstAt
            ? null
            : (1000 * (e.last - e.first)) / (e.lastAt - e.firstAt)
        case 'p95':
        case 'p99': {
          const values = e.values!.sort((a, b) => a - b)
          const rank = (values.length - 1) * (query.metric === 'p95' ? 0.95 : 0.99)
          const low = Math.floor(rank)
          return values[low]! + (values[Math.ceil(rank)]! - values[low]!) * (rank - low)
        }
        case 'count':
          return e.count
        case 'sum':
          return e.sum
        case 'avg':
          return e.count === 0 ? 0 : e.sum / e.count
        case 'min':
          return e.min
        case 'max':
          return e.max
      }
    }

    // Top-N truncation by total metric value.
    const topN = query.topN ?? 10
    const totals: [string, number][] = []
    for (const [key, inner] of seriesMap) {
      let total: number | undefined
      for (const e of inner.values()) {
        const value = reduce(e)
        if (value != null) total = (total ?? 0) + value
      }
      if (total != null) totals.push([key, total])
    }
    totals.sort((a, b) => b[1] - a[1])
    const keep = new Set(totals.slice(0, topN).map(([k]) => k))
    const otherInner = new Map<string, Bucket>()
    for (const [key, inner] of seriesMap) {
      if (keep.has(key)) continue
      if (isSampleMetric(query.metric)) {
        seriesMap.delete(key)
        continue
      }
      for (const [bucket, e] of inner) {
        const cur = otherInner.get(bucket)
        if (!cur) {
          otherInner.set(bucket, { ...e })
        } else {
          cur.sum += e.sum
          cur.count += e.count
          if (e.min < cur.min) cur.min = e.min
          if (e.max > cur.max) cur.max = e.max
        }
      }
      seriesMap.delete(key)
    }
    if (otherInner.size > 0) seriesMap.set('__other__', otherInner)

    const seriesOut: TimeSeriesSeries[] = []
    for (const [key, inner] of seriesMap) {
      const points = Array.from(inner.entries())
        .flatMap(([date, e]) => {
          const value = reduce(e)
          return value === null ? [] : [{ date, value }]
        })
        .sort((a, b) => a.date.localeCompare(b.date))
      if (points.length) seriesOut.push({ key, points })
    }

    return seriesOut
  }

  /** Delegate-only clients and filters that require Prisma still cover the full range. */
  private async *timeSeriesRows(filters: Record<string, unknown>, query: TimeSeriesQuery) {
    const id = this.idField.name
    const select: Record<string, true> = { [id]: true, [query.dateField]: true }
    if (query.field) select[query.field] = true
    if (query.groupBy) select[query.groupBy] = true
    const range = { [query.dateField]: { gte: query.from, lte: query.to } }
    const where = Object.keys(filters).length ? { AND: [filters, range] } : range
    const take = Math.min(5000, this.timeSeriesRowCap)
    let cursor: unknown
    while (true) {
      const rows = (await this.delegate().findMany({
        where,
        select,
        orderBy: { [id]: 'asc' },
        take,
        ...(cursor === undefined ? {} : { cursor: { [id]: cursor }, skip: 1 }),
      })) as Array<Record<string, unknown>>
      yield* rows
      if (rows.length < take) return
      const last = rows.at(-1)?.[id]
      if (last == null || last === cursor) throw new Error('Time-series cursor did not advance')
      cursor = last
    }
  }

  override async transaction<T>(fn: () => Promise<T>): Promise<T> {
    const active = txStorage.getStore()
    // Already inside a transaction on this client — join it (Prisma's
    // interactive transactions don't nest).
    if (active && active.base === this.client) return fn()
    if (typeof this.client.$transaction !== 'function') return fn()
    return this.client.$transaction((tx) => txStorage.run({ base: this.client, tx }, fn))
  }

  /**
   * Resolve a physical column name back to its Prisma field name, honouring
   * `@map`. Falls back to the field name itself so unmapped schemas work.
   */
  private fieldNameForColumn(column: string): string | undefined {
    return this.model.fields.find((f) => (f.dbName ?? f.name) === column)?.name
  }

  /**
   * Split a constraint/index name (`Model_a_b_key`) into Prisma field names.
   * Returns `[]` when the name doesn't belong to this model's table — that
   * happens on delete-restrict, where the violated constraint lives on the
   * *referencing* table.
   */
  private fieldNamesFromIndex(index: string): string[] {
    const table = this.model.dbName ?? this.model.name
    if (!index.startsWith(`${table}_`)) return []
    const body = index.slice(table.length + 1).replace(/_(fkey|key|pkey|idx)$/, '')
    if (!body) return []
    const direct = this.fieldNameForColumn(body)
    if (direct) return [direct]
    // Composite constraints join columns with `_`, and a column may itself
    // contain one — walk the segments longest-match-first.
    const segments = body.split('_')
    const names: string[] = []
    let i = 0
    while (i < segments.length) {
      let matched = false
      for (let j = segments.length; j > i; j--) {
        const name = this.fieldNameForColumn(segments.slice(i, j).join('_'))
        if (!name) continue
        names.push(name)
        i = j
        matched = true
        break
      }
      if (!matched) return []
    }
    return names
  }

  /**
   * Prisma 7 driver adapters (`@prisma/adapter-pg` and friends) no longer
   * emit the Rust engine's `meta.target` / `meta.field_name`. Constraint
   * details now arrive under `meta.driverAdapterError.cause.constraint` in
   * one of three shapes: `{ fields }` (column list, typical for P2002),
   * `{ index }` (constraint name, typical for P2003) or `{ foreignKey }`
   * (no detail at all). Normalise every shape onto Prisma field names.
   */
  private constraintFieldNames(meta: PrismaErrorMeta | undefined): string[] {
    const constraint = meta?.driverAdapterError?.cause?.constraint
    if (!constraint) return []
    if (Array.isArray(constraint.fields)) {
      return constraint.fields
        .map((c) => this.fieldNameForColumn(c))
        .filter((f): f is string => typeof f === 'string')
    }
    if (typeof constraint.index === 'string') return this.fieldNamesFromIndex(constraint.index)
    return []
  }

  /**
   * Map Prisma's known error shapes onto a core ValidationError so the action
   * layer can render per-field messages. Unknown errors propagate as-is.
   */
  private toValidationError(err: unknown): unknown {
    if (!err || typeof err !== 'object') return err
    const e = err as {
      code?: string
      name?: string
      constructor?: { name?: string }
      meta?: PrismaErrorMeta
      message?: string
    }
    if (e.code === 'P2002') {
      const fields = Array.isArray(e.meta?.target)
        ? e.meta.target
        : this.constraintFieldNames(e.meta)
      if (fields.length === 0) {
        // Constraint details unavailable (`{ foreignKey: true }`, or an index
        // we can't map) — still a 400, just without a field anchor.
        return new ValidationError(
          {},
          { type: 'unique', message: 'a record with these values already exists' },
        )
      }
      return new ValidationError(
        Object.fromEntries(
          fields.map((f) => [f, { type: 'unique', message: `${f} must be unique` }]),
        ),
      )
    }
    if (e.code === 'P2003') {
      // The legacy engine's `field_name` is either a bare field or a
      // constraint name (sometimes suffixed with ` (index)`).
      const legacy = e.meta?.field_name?.replace(/\s*\(index\)$/, '')
      const fields = legacy
        ? this.fieldNameForColumn(legacy)
          ? [this.fieldNameForColumn(legacy)!]
          : this.fieldNamesFromIndex(legacy)
        : this.constraintFieldNames(e.meta)
      if (fields.length === 0) {
        // The constraint sits on another table: something still points at
        // this record (delete-restrict), rather than this record pointing at
        // a missing one.
        return new ValidationError(
          {},
          { type: 'foreignKey', message: 'this record is still referenced by related records' },
        )
      }
      return new ValidationError(
        Object.fromEntries(
          fields.map((f) => [f, { type: 'foreignKey', message: 'related record not found' }]),
        ),
      )
    }
    // `PrismaClientValidationError` covers missing required arguments and
    // type mismatches. Surface as a field-level ValidationError so the
    // controller layer returns 400 instead of leaking a 500 stack trace.
    const name = e.name ?? e.constructor?.name
    if (name === 'PrismaClientValidationError' && typeof e.message === 'string') {
      const message = e.message
      // Match `Argument \`field\` is missing.` (Prisma 7 message format).
      const missing = message.match(/Argument `([^`]+)` is missing\./)
      if (missing?.[1]) {
        return new ValidationError({
          [missing[1]]: { type: 'required', message: `${missing[1]} is required` },
        })
      }
      // `Argument \`field\`: Invalid value provided.` covers type mismatches.
      const invalid = message.match(/Argument `([^`]+)`:\s*([^\n]+)/)
      if (invalid?.[1]) {
        return new ValidationError({
          [invalid[1]]: { type: 'invalid', message: invalid[2]?.trim() ?? 'invalid value' },
        })
      }
      // Generic fallback so the user still gets a 400 with a hint.
      return new ValidationError(
        {},
        { type: 'validation', message: message.split('\n').slice(-2).join(' ').trim() },
      )
    }
    return err
  }
}

/**
 * Coerce a stringified scalar back to its declared Prisma type. Required
 * because form-encoded payloads (`multipart/form-data`, urlencoded HTML
 * forms) round-trip every value as a string; Prisma 7's strict type
 * checker then rejects the create with a `PrismaClientValidationError`
 * (e.g. `inStock: "true"` instead of `inStock: true`). Invalid strings
 * pass through unchanged so Prisma can still surface a precise error.
 */
const coerceFormScalar = (value: string, prismaType: string): unknown => {
  switch (prismaType) {
    case 'Boolean': {
      if (value === 'true' || value === '1' || value === 'on') return true
      if (value === 'false' || value === '0' || value === 'off') return false
      return value
    }
    case 'Int':
    case 'BigInt': {
      if (value === '') return value
      const n = Number(value)
      if (!Number.isFinite(n) || !Number.isInteger(n)) return value
      return prismaType === 'BigInt' ? BigInt(value) : n
    }
    case 'Float':
    case 'Decimal': {
      if (value === '') return value
      const n = Number(value)
      return Number.isFinite(n) ? n : value
    }
    default:
      return value
  }
}
