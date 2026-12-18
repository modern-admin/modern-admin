// Common adapter-layer types shared by BaseDatabase / BaseResource /
// BaseProperty / BaseRecord and built-in actions.

import type { AggregationOpName, AggregationStep } from '../dashboard/store.js'
import type { PropertyErrors, RecordError } from '../errors'

/**
 * Built-in property type tags. Custom values are allowed but should be
 * mapped to one of these in the UI/transport layer.
 */
export type PropertyType =
  | 'string'
  | 'number'
  | 'float'
  | 'boolean'
  | 'date'
  | 'datetime'
  | 'mixed'
  | 'reference'
  | 'key-value'
  | 'richtext'
  | 'markdown'
  | 'textarea'
  | 'password'
  | 'currency'
  | 'phone'
  | 'uuid'
  | 'json'
  | 'enum'
  | 'previewMedia'
  | 'file'
  | 'm2m'
  | 'money'
  | 'color'

/**
 * Flat record params: dotted-path keys to scalar values. This is the canonical
 * shape used everywhere — flatten/unflatten happens at adapter boundaries.
 */
export type ParamsType = Record<string, unknown>

export type SortDirection = 'asc' | 'desc'

export interface FindOptions {
  limit?: number
  offset?: number
  sort?: {
    sortBy?: string
    tieBreaker?: string
    direction?: SortDirection
  }
}

/**
 * Cursor-based pagination — extension over AdminJS' offset-only model.
 */
export interface StreamOptions {
  /**
   * Opaque adapter-defined resume token. Only adapters that override
   * `streamFind` with real cursor semantics support it — the base
   * implementation paginates by offset and throws `NotImplementedError`
   * rather than silently restarting from the first page.
   */
  cursor?: string
  pageSize?: number
  sort?: { sortBy: string; direction: SortDirection }
}

/**
 * Aggregations exposed via the GraphQL transport. Adapters that don't support
 * aggregations should throw `NotImplementedError`.
 */
export type AggregationOp = 'count' | 'sum' | 'avg' | 'min' | 'max'

export interface AggregationRequest {
  op: AggregationOp
  field?: string
  groupBy?: string[]
}

export interface AggregationResult {
  group: Record<string, unknown>
  value: number | null
}

// ─── Time-series aggregation ─────────────────────────────────────────────

/**
 * Time bucket granularity. `'all'` collapses the whole range into a single
 * bucket — used for KPI tiles where we just want a scalar.
 */
export type TimeSeriesStep = AggregationStep

export interface TimeSeriesQuery {
  /** Property path of the date/datetime column used for X-axis bucketing. */
  dateField: string
  step: TimeSeriesStep
  metric: AggregationOpName
  /** Required for every metric except count. */
  field?: string
  from: Date
  to: Date
  /**
   * Optional secondary breakdown — produces one series per distinct value.
   * Adapters return the top N series. Only count, sum, avg, min and max
   * combine the remaining groups into an "other" bucket.
   */
  groupBy?: string
  /** Default 10. Larger values may impact response size. */
  topN?: number
  /**
   * Include the equal-length preceding window in `previous` for charts and KPIs.
   */
  comparePrevious?: boolean
}

export interface TimeSeriesPoint {
  /** UTC ISO instant for sub-day steps, otherwise `YYYY-MM-DD`. For `step: 'all'` this is the from-date. */
  date: string
  value: number
}

export interface TimeSeriesSeries {
  /** Series identifier. `'__total__'` when no `groupBy` is set. */
  key: string
  points: TimeSeriesPoint[]
}

export interface TimeSeriesResult {
  series: TimeSeriesSeries[]
  /** Populated when `comparePrevious: true`. */
  previous?: TimeSeriesSeries[]
  /**
   * Raw SQL the adapter executed. Returned for inspection only — the
   * controller decides whether to forward it to the client based on the
   * caller's role.
   */
  sql?: string
  /**
   * `true` when the adapter could not aggregate the full window and the
   * returned series reflect only a capped subset of matching rows.
   */
  truncated?: boolean
  rollup?: { cached: number; computed: number; refreshedAt?: string }
}

/**
 * Wire-friendly representation of a record. Decoupled from any UI framework.
 */
export interface RecordJSON {
  version?: string
  id: string
  title: string
  params: ParamsType
  populated: Record<string, RecordJSON | unknown>
  errors: PropertyErrors
  baseError: RecordError | null
  /**
   * Names of the record-scoped actions this particular record offers —
   * `isVisible` + `isAccessible` resolved with the record in context.
   *
   * Record actions are per-row by nature (`isVisible: (ctx) =>
   * ctx.record?.params.inStock === true` only means something once there is
   * a record), so `ResourceJSON.actions` cannot answer the question and the
   * UI has to consult this list instead.
   *
   * Attached by `ModernAdmin.invoke()` to every record it returns; absent
   * on records built outside the action pipeline, which callers should read
   * as "no opinion — show everything".
   */
  recordActions?: string[]
}
