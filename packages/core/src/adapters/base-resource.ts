import { uuidv7 } from '../utils/uuid.js'
import type { RollupQuery, RollupRow } from '../analytics/rollup.js'
import { ForbiddenError, NotImplementedError, ValidationError } from '../errors'
import type { ResourceTenancy, TenantContext } from '../tenancy.js'
import type { ResourceDecorator } from '../decorators/resource-decorator.js'
import { Filter } from '../filter/filter.js'
import { BaseRecord } from './base-record.js'
import type { BaseProperty } from './base-property.js'
import type {
  AggregationRequest,
  AggregationResult,
  FindOptions,
  ParamsType,
  StreamOptions,
  TimeSeriesQuery,
  TimeSeriesResult,
} from './types.js'

/**
 * Abstract resource. Adapters subclass this to expose ORM-specific tables /
 * collections. The contract is wider than AdminJS' to support GraphQL
 * aggregations, cursor-based streaming, and atomic batch operations.
 */
export abstract class BaseResource {
  /** @internal — assigned by ResourcesFactory at decoration time. */
  public _decorated: ResourceDecorator | null = null
  private archived = false
  protected tenancy?: ResourceTenancy

  supportsRecordLifecycle(_field: string, _kind: 'version' | 'archive'): boolean {
    return false
  }

  forRecycleBin(): this {
    return Object.assign(Object.create(Object.getPrototypeOf(this)), this, {
      archived: true,
    }) as this
  }

  protected archivePredicate() {
    const field = this._decorated?.options.recycleBin?.field
    return field ? { field, archived: this.archived } : undefined
  }

  protected lifecycleData(params: ParamsType, create = false): ParamsType {
    const version = this._decorated?.options.optimisticLock?.field
    const deletedAt = this._decorated?.options.recycleBin?.field
    if (!version && !deletedAt) return params
    const data = { ...params }
    if (version) data[version] = uuidv7()
    if (deletedAt) {
      delete data[deletedAt]
      if (create) data[deletedAt] = null
    }
    return data
  }

  protected archiveData(value: Date | null): ParamsType {
    const field = this._decorated?.options.recycleBin?.field
    if (!field) throw new NotImplementedError('archive')
    return { ...this.lifecycleData({}), [field]: value }
  }

  restore?(id: string): Promise<ParamsType>

  private tenant?: TenantContext
  private validateTenantReferences?: (params: ParamsType) => Promise<void>

  /** Adapters returning true must enforce owner predicates on every data entry point. */
  supportsTenantIsolation(_field: string): boolean {
    return false
  }

  /** @internal Set when the resource is registered in a tenancy-enabled admin. */
  configureTenancy(policy: ResourceTenancy): void {
    this.tenancy = Object.freeze(policy)
  }

  /** Bind a registered adapter to the verified organization for one invocation. */
  forTenant(
    tenant: TenantContext,
    validateTenantReferences?: (params: ParamsType) => Promise<void>,
  ): this {
    if (this.tenancy?.mode !== 'tenant') return this
    if (this.tenant && this.tenant.tenantId !== tenant.tenantId) throw new ForbiddenError()
    return Object.assign(Object.create(Object.getPrototypeOf(this)), this, {
      tenant,
      validateTenantReferences,
    }) as this
  }

  get tenantContext(): TenantContext | undefined {
    return this.tenant
  }

  protected ownerPredicate(): { field: string; tenantId: string } | undefined {
    if (this.tenancy?.mode !== 'tenant') return undefined
    if (!this.tenant) throw new ForbiddenError()
    return { field: this.tenancy.field, tenantId: this.tenant.tenantId }
  }

  protected async tenantWrite(params: ParamsType, create = false): Promise<ParamsType> {
    this.assertMutationAllowed()
    const owner = this.ownerPredicate()
    if (!owner) return params
    this.rejectOwnerInput(params)
    await this.validateTenantReferences?.(params)
    return create ? { ...params, [owner.field]: owner.tenantId } : params
  }

  protected assertMutationAllowed(): void {
    if (this.tenancy?.mode === 'sharedReadOnly') throw new ForbiddenError()
    this.ownerPredicate()
  }

  /** @internal The owner is server-assigned and immutable, including in transformed payloads. */
  rejectOwnerInput(params: ParamsType): void {
    const owner = this.ownerPredicate()
    if (
      owner &&
      Object.keys(params).some((path) => path === owner.field || path.startsWith(owner.field + '.'))
    ) {
      throw new ValidationError({
        [owner.field]: { type: 'invalid', message: 'Organization is assigned by the server' },
      })
    }
  }

  /** @internal Preserve BaseRecord.save() for an already hydrated record. */
  recordSaveParams(params: ParamsType): ParamsType {
    const owner = this.ownerPredicate()
    if (!owner || params[owner.field] !== owner.tenantId) return params
    const { [owner.field]: _, ...writable } = params
    return writable
  }

  /**
   * Adapters may override to filter raw resources they don't support. Used by
   * ResourcesFactory to pick a Resource subclass for a raw input.
   */
  static isAdapterFor(_rawResource: unknown): boolean {
    return false
  }

  /** Exhaustive, unranked bucket statistics. An unsupported plan returns undefined. */
  aggregateRollup?(query: RollupQuery): Promise<RollupRow[] | undefined>

  abstract id(): string

  abstract databaseName(): string

  /** Optional sidebar grouping label. Falls back to "other" by default. */
  databaseType(): string {
    return 'other'
  }

  abstract properties(): BaseProperty[]

  /** Lookup property by dotted path. Default impl walks `properties()`. */
  property(path: string): BaseProperty | null {
    return this.properties().find((p) => p.path() === path) ?? null
  }

  abstract count(filter: Filter): Promise<number>

  abstract find(filter: Filter, options: FindOptions): Promise<BaseRecord[]>

  abstract findOne(id: string): Promise<BaseRecord | null>

  abstract findMany(ids: Array<string | number>): Promise<BaseRecord[]>

  abstract create(params: ParamsType): Promise<ParamsType>

  abstract update(id: string, params: ParamsType): Promise<ParamsType>
  /** Atomically apply a patch only if the stored values still match the supplied scalar fields. */
  updateIf?(id: string, params: ParamsType, expected: ParamsType): Promise<ParamsType | null>

  abstract delete(id: string): Promise<void>

  /**
   * Delete every record matching `filter`, returning the number of rows
   * actually removed.
   *
   * The default implementation paginates `find` to collect all matching ids
   * (so it never silently caps at an arbitrary `limit`), then issues
   * single-row `delete`s in bounded-concurrency chunks rather than a single
   * unbounded `Promise.all` storm. A failing delete is isolated: it neither
   * aborts the sweep nor rejects the whole call, and the returned count
   * reflects only rows that were successfully deleted.
   *
   * Adapters with a native bulk delete (Prisma `deleteMany`, Drizzle
   * `delete().where()`) should override to collapse this into a single SQL
   * statement.
   */
  async deleteMany(
    filter: Filter,
    options?: { pageSize?: number; concurrency?: number },
  ): Promise<number> {
    const pageSize = Math.max(1, options?.pageSize ?? 500)
    const concurrency = Math.max(1, options?.concurrency ?? 10)
    // Collect matching ids up front so deleting rows can't shift the offset
    // window mid-sweep (which would skip or re-scan rows).
    const ids: string[] = []
    let offset = 0
    for (;;) {
      const batch = await this.find(filter, { limit: pageSize, offset })
      if (batch.length === 0) break
      for (const record of batch) ids.push(String(record.id()))
      if (batch.length < pageSize) break
      offset += pageSize
    }
    let deleted = 0
    for (let i = 0; i < ids.length; i += concurrency) {
      const chunk = ids.slice(i, i + concurrency)
      const settled = await Promise.allSettled(chunk.map((id) => this.delete(id)))
      for (const result of settled) if (result.status === 'fulfilled') deleted += 1
    }
    return deleted
  }

  /**
   * Search across many string fields with a single substring query.
   *
   * Returns up to `options.limit` records whose value in **any** of the
   * listed `fields` contains `query` (case-insensitive). Used by the
   * built-in `search` action that powers the global-search palette and
   * reference/autocomplete pickers.
   *
   * The default implementation issues one `find()` per field with a
   * `contains` filter (operator `null` → adapter's default contains
   * semantics) and dedupes results by id while preserving discovery
   * order. Adapters with native OR support (Prisma, Drizzle, SQL) should
   * override with a single query for an order-of-magnitude speedup and
   * to push limiting/sorting into the database engine.
   */
  async search(
    query: string,
    fields: string[],
    options?: { limit?: number },
  ): Promise<BaseRecord[]> {
    const limit = options?.limit ?? 50
    if (!query || fields.length === 0) return []
    const seen = new Set<string>()
    const results: BaseRecord[] = []
    for (const field of fields) {
      if (results.length >= limit) break
      const filter = new Filter({ [field]: query }, this)
      const batch = await this.find(filter, { limit, offset: 0 })
      for (const record of batch) {
        const key = String(record.id())
        if (seen.has(key)) continue
        seen.add(key)
        results.push(record)
        if (results.length >= limit) break
      }
    }
    return results
  }

  /**
   * Return distinct (unique) non-null string values for a given field,
   * ordered ascending, limited to `options.limit` results. When `search`
   * is provided, only values matching the substring (case-insensitive)
   * are returned. Default implementation returns an empty array —
   * adapters should override for real support.
   */
  async distinct(
    _field: string,
    _options?: { limit?: number; search?: string },
  ): Promise<string[]> {
    return []
  }

  /** Build an in-memory record without persisting it. */
  build(params: ParamsType): BaseRecord {
    return new BaseRecord(params, this)
  }

  /**
   * Cursor-based streaming. Default impl falls back to offset pagination via
   * `find`, which adapters should override for true cursor semantics.
   *
   * `options.cursor` has no meaning without that override — resuming would
   * silently restart from the first page, quietly duplicating every row an
   * export or migration had already processed. Reject it instead.
   */
  async *streamFind(filter: Filter, options: StreamOptions = {}): AsyncIterable<BaseRecord> {
    if (options.cursor != null) {
      throw new NotImplementedError(
        `${this.constructor.name}#streamFind does not support "cursor" — it paginates by offset. Override streamFind to implement cursor semantics.`,
      )
    }
    const pageSize = options.pageSize ?? 100
    let offset = 0
    while (true) {
      const batch = await this.find(filter, {
        limit: pageSize,
        offset,
        ...(options.sort ? { sort: options.sort } : {}),
      })
      if (batch.length === 0) return
      for (const rec of batch) yield rec
      if (batch.length < pageSize) return
      offset += pageSize
    }
  }

  /** Aggregations are optional. Default impl rejects. */
  async aggregate(_filter: Filter, _req: AggregationRequest): Promise<AggregationResult[]> {
    throw new NotImplementedError(`${this.constructor.name}#aggregate`)
  }

  /**
   * Time-series aggregation — returns one or more series of `{date, value}`
   * points produced by `DATE_TRUNC(step, dateField)` (or the dialect-equivalent).
   * Optional only because non-relational adapters cannot implement it
   * efficiently; the dashboard UI degrades gracefully when the method is
   * missing or rejects with `NotImplementedError`.
   */
  async aggregateTimeSeries(
    _filter: Filter,
    _query: TimeSeriesQuery,
    _accessFilter?: Filter,
  ): Promise<TimeSeriesResult> {
    throw new NotImplementedError(`${this.constructor.name}#aggregateTimeSeries`)
  }

  /**
   * Whether `aggregateTimeSeries` is implemented by this adapter. Used by
   * the controller to advertise capability so the dashboard can hide the
   * chart builder for unsupported sources.
   */
  supportsTimeSeries(): boolean {
    return false
  }

  /**
   * Run a callback inside a transaction. Default impl just runs the callback;
   * adapters should override to provide real transactional semantics.
   */
  async transaction<T>(fn: () => Promise<T>): Promise<T> {
    return fn()
  }

  /**
   * Returns the property path to use as the human-readable record title.
   * Checks the decorator's `titleProperty` option first; falls back to the
   * first property whose `isTitle()` returns true (TITLE_COLUMN_NAMES match).
   */
  titlePropertyPath(): string | null {
    const override = (this._decorated?.options as { titleProperty?: string } | null)?.titleProperty
    if (override) return override
    return (
      this.properties()
        .find((p) => p.isTitle())
        ?.path() ?? null
    )
  }

  /** @internal */
  assignDecorator(decorator: ResourceDecorator): void {
    this._decorated = decorator
  }

  decorate(): ResourceDecorator {
    if (!this._decorated) {
      throw new Error(`Resource "${this.id()}" has not been decorated yet`)
    }
    return this._decorated
  }
}
