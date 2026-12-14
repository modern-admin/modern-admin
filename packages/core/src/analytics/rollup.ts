import { z } from 'zod'
import { filterMapZ, type FilterMap } from '../filter/filter.js'
import type { CurrentAdmin } from '../ports'
import { uuidv7 } from '../utils/uuid.js'

export const HOUR = 3600000
export const DAY = 24 * HOUR
const grainZ = z.enum(['hour', 'day'])
export type Grain = z.infer<typeof grainZ>
const name = z.string().min(1)
const metricZ = z.union([
  z.object({ metric: z.literal('count') }),
  z.object({ metric: z.enum(['sum', 'avg', 'min', 'max']), field: name }),
])
export const rollupOptionsZ = z.object({
  mode: z.enum(['auto', 'manual']).optional(),
  granularity: z.array(grainZ).nonempty().optional(),
  timezone: z
    .string()
    .refine((value) => {
      try {
        new Intl.DateTimeFormat('en', { timeZone: value })
        return true
      } catch {
        return false
      }
    })
    .optional(),
  precompute: z
    .array(
      z.object({
        dateField: name,
        dimensions: z.array(name).max(8).optional(),
        metrics: z.array(metricZ).nonempty(),
        filters: filterMapZ.optional(),
      }),
    )
    .optional(),
  refresh: z
    .object({
      reprocessLastDays: z.int().min(0).max(365).optional(),
      backfillDays: z.int().positive().max(36500).optional(),
      reconcileDays: z.int().positive().max(36500).optional(),
    })
    .optional(),
  retentionDays: z.int().positive().max(36500).optional(),
  maxGroups: z.int().positive().max(10000).optional(),
  maxDefinitions: z.int().positive().max(500).optional(),
  version: name.optional(),
})
export type RollupOptions = z.infer<typeof rollupOptionsZ>
export interface AnalyticsScope {
  key: string
  filters: FilterMap
}
export const analyticsOptionsZ = z.object({
  rollups: z.union([z.boolean(), rollupOptionsZ]),
  scope: z
    .custom<(admin: CurrentAdmin | undefined) => AnalyticsScope>((fn) => typeof fn === 'function')
    .optional(),
})

export interface RollupDefinition {
  dateField: string
  dimensions: string[]
  field?: string
  filters: FilterMap
}
export interface RollupQuery extends RollupDefinition {
  from: Date
  /** Exclusive upper bound. */
  until: Date
  grain: Grain
  limit: number
}
export interface RollupStats {
  dimensions: (string | null)[]
  count: number
  nonNullCount: number
  sum: number
  min: number | null
  max: number | null
}
export interface RollupRow extends RollupStats {
  /** UTC ISO date or hour (YYYY-MM-DD or YYYY-MM-DDTHH). */
  bucket: string
}

/** Normalize SQL numeric types (including decimal strings and bigint counts). */
export function rollupRow(row: Record<string, unknown>, dimensions: (string | null)[]): RollupRow {
  return {
    bucket: String(row.bucket),
    dimensions,
    count: Number(row.records),
    nonNullCount: Number(row.present ?? 0),
    sum: Number(row.total ?? 0),
    min: row.low == null ? null : Number(row.low),
    max: row.high == null ? null : Number(row.high),
  }
}

export interface RollupKey {
  resource: string
  definitionHash: string
  scopeHash: string
  grain: Grain
}
export interface RollupInterval {
  from: Date
  until: Date
}
export interface RollupEntry extends RollupKey {
  id: string
  dateField: string
  bucketStart: Date
  computedAt: Date
  /** Empty arrays are complete, empty periods. */
  groups: RollupStats[]
}
export interface RollupInvalidation extends RollupInterval {
  dateField?: string
}
export interface IAnalyticsRollupStore {
  version(resource: string): Promise<string>
  read(key: RollupKey, range: RollupInterval): Promise<RollupEntry[]>
  /** Background scans can check coverage without fetching group payloads. */
  coverage?(key: RollupKey, range: RollupInterval): Promise<Date[]>
  /** One batch of unique starts for a single RollupKey. Atomically reject
   * stale computations if any invalidation intervened. */
  publish(resource: string, version: string, entries: RollupEntry[]): Promise<boolean>
  invalidate(resource: string, intervals?: RollupInvalidation[]): Promise<void>
  prune(resource: string, before: Date, unusedBefore: Date): Promise<void>
}

export function grainMs(grain: Grain) {
  return grain === 'day' ? DAY : HOUR
}

export class MemoryAnalyticsRollupStore implements IAnalyticsRollupStore {
  private readonly entries = new Map<string, RollupEntry>()
  private readonly versions = new Map<string, string>()
  constructor(private readonly capacity = 10000) {}
  async version(resource: string) {
    let version = this.versions.get(resource)
    if (!version) {
      version = uuidv7()
      this.versions.set(resource, version)
    }
    return version
  }
  async read(key: RollupKey, range: RollupInterval) {
    return [...this.entries.values()].filter(
      (e) =>
        e.resource === key.resource &&
        e.scopeHash === key.scopeHash &&
        e.definitionHash === key.definitionHash &&
        e.grain === key.grain &&
        e.bucketStart >= range.from &&
        e.bucketStart < range.until,
    )
  }
  async publish(resource: string, version: string, entries: RollupEntry[]) {
    if (this.versions.get(resource) !== version) return false
    for (const entry of entries) {
      const key = JSON.stringify([
        resource,
        entry.definitionHash,
        entry.scopeHash,
        entry.grain,
        entry.bucketStart,
      ])
      this.entries.set(key, entry)
      if (this.entries.size > this.capacity) this.entries.delete(this.entries.keys().next().value!)
    }
    return true
  }
  async invalidate(resource: string, intervals?: RollupInvalidation[]) {
    this.versions.set(resource, uuidv7())
    for (const [key, e] of this.entries) {
      if (
        e.resource === resource &&
        (!intervals ||
          intervals.some(
            (i) =>
              (!i.dateField || i.dateField === e.dateField) &&
              e.bucketStart < i.until &&
              +e.bucketStart + grainMs(e.grain) > +i.from,
          ))
      )
        this.entries.delete(key)
    }
  }
  async prune(resource: string, before: Date, unusedBefore: Date) {
    this.versions.set(resource, uuidv7())
    for (const [key, e] of this.entries)
      if (e.resource === resource && (e.bucketStart < before || e.computedAt < unusedBefore))
        this.entries.delete(key)
  }
}
