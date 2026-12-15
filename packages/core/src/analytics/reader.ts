import type { BaseResource } from '../adapters/base-resource.js'
import { uuidv7 } from '../utils/uuid.js'
import { mergeStats } from './aggregate.js'
import {
  DAY,
  grainMs,
  type Grain,
  type IAnalyticsRollupStore,
  type RollupDefinition,
  type RollupEntry,
  type RollupKey,
  type RollupStats,
} from './rollup.js'

export class RollupInvalidatedError extends Error {}

export interface ReadPlan {
  store: IAnalyticsRollupStore
  resource: BaseResource
  definition: RollupDefinition
  identity: Omit<RollupKey, 'grain'>
  version: string
  grains: Grain[]
  maxGroups: number
  now: number
  retainFrom: number
}
export interface ReadStats {
  cached: number
  computed: number
  refreshedAt?: string
}
interface Slot {
  start: number
  end: number
  grain: Grain
  closed: boolean
  groups?: RollupStats[]
}

function slots(plan: ReadPlan, start: number, end: number, hourly: boolean): Slot[] {
  const result: Slot[] = []
  while (start < end) {
    const fullDay = start % DAY === 0 && start + DAY <= Math.min(end, plan.now)
    const grain =
      (!hourly && fullDay && plan.grains.includes('day')) || !plan.grains.includes('hour')
        ? 'day'
        : 'hour'
    const size = grainMs(grain)
    const next = Math.min(end, (Math.floor(start / size) + 1) * size)
    const closed = next - start === size && next <= plan.now && start >= plan.retainFrom
    result.push({ start, end: next, grain, closed })
    start = next
  }
  return result
}

async function load(
  plan: ReadPlan,
  list: Slot[],
  grain: Grain,
  stats: ReadStats,
  coverageOnly = false,
) {
  const wanted = new Map(list.filter((s) => s.grain === grain && s.closed).map((s) => [s.start, s]))
  if (!wanted.size) return
  const starts = [...wanted.keys()]
  const key = { ...plan.identity, grain }
  const range = { from: new Date(starts[0]!), until: new Date(starts.at(-1)! + grainMs(grain)) }
  if (coverageOnly && plan.store.coverage) {
    for (const date of await plan.store.coverage(key, range)) {
      const slot = wanted.get(+date)
      if (!slot) continue
      slot.groups = []
      stats.cached++
    }
    return
  }
  const entries = await plan.store.read(key, range)
  for (const entry of entries) {
    const slot = wanted.get(+entry.bucketStart)
    if (!slot) continue
    slot.groups = entry.groups
    stats.cached++
    const updated = entry.computedAt.toISOString()
    if (!stats.refreshedAt || stats.refreshedAt < updated) stats.refreshedAt = updated
  }
}

async function publish(plan: ReadPlan, list: Slot[], stats: ReadStats) {
  const entries: RollupEntry[] = []
  for (const slot of list) {
    if (!slot.closed || !slot.groups) continue
    entries.push({
      ...plan.identity,
      grain: slot.grain,
      id: uuidv7(),
      dateField: plan.definition.dateField,
      bucketStart: new Date(slot.start),
      computedAt: new Date(plan.now),
      groups: slot.groups,
    })
  }
  if (!entries.length) return
  if (!(await plan.store.publish(plan.identity.resource, plan.version, entries)))
    throw new RollupInvalidatedError('Rollup invalidated during aggregation')
  stats.refreshedAt = new Date(plan.now).toISOString()
}

// Query contiguous misses together. Limit the result before crossing the
// driver boundary. Overflow falls back to the full database time-series query.
async function fill(plan: ReadPlan, list: Slot[], stats: ReadStats) {
  for (let i = 0; i < list.length;) {
    const first = list[i]!
    if (first.groups) {
      i++
      continue
    }
    const batch = [first]
    i++
    while (i < list.length && batch.length < Math.min(64, Math.floor(50000 / plan.maxGroups))) {
      const next = list[i]!
      if (next.groups || next.grain !== first.grain || next.start !== batch.at(-1)!.end) break
      batch.push(next)
      i++
    }
    const limit = Math.min(50000, plan.maxGroups * batch.length)
    const rows = await plan.resource.aggregateRollup!({
      ...plan.definition,
      grain: first.grain,
      from: new Date(first.start),
      until: new Date(batch.at(-1)!.end),
      limit,
    })
    if (!rows || rows.length > limit) return false
    const byBucket = new Map<string, RollupStats[]>()
    for (const slot of batch) {
      slot.groups = []
      byBucket.set(
        new Date(slot.start).toISOString().slice(0, slot.grain === 'day' ? 10 : 13),
        slot.groups,
      )
    }
    for (const { bucket, ...row } of rows) {
      const groups = byBucket.get(bucket)
      if (!groups || groups.length >= plan.maxGroups) return false
      groups.push(row)
    }
    stats.computed += batch.length
    await publish(plan, batch, stats)
  }
  return true
}

/** Read in bounded chunks so a backfill can span years without buffering them. */
export async function readWindow(
  plan: ReadPlan,
  start: number,
  end: number,
  hourly: boolean,
  stats: ReadStats,
  consume?: (start: number, groups: RollupStats[]) => boolean,
) {
  if (hourly && !plan.grains.includes('hour')) return false
  while (start < end) {
    const dense = hourly || !plan.grains.includes('day')
    const days = dense && consume ? Math.max(1, Math.floor(50000 / (24 * plan.maxGroups))) : 64
    const next = Math.min(end, Math.floor(start / DAY) * DAY + Math.min(days, 64) * DAY)
    const list = slots(plan, start, next, hourly)
    await load(plan, list, 'day', stats, !consume)
    // Complete partially populated days from their existing hours. A cold
    // historical day goes directly to one daily GROUP BY.
    const missing = list.filter((s) => s.grain === 'day' && s.closed && !s.groups)
    const hours = plan.grains.includes('hour')
      ? missing.flatMap((s) => slots(plan, s.start, s.end, true))
      : []
    await load(
      plan,
      [...hours, ...list.filter((s) => s.grain === 'hour')].sort((a, b) => a.start - b.start),
      'hour',
      stats,
      !consume && !hours.length,
    )
    for (const [index, day] of missing.entries()) {
      const parts = hours.slice(index * 24, (index + 1) * 24)
      if (!parts.some((p) => p.groups)) continue
      if (!(await fill(plan, parts, stats))) return false
      const merged = new Map<string, RollupStats>()
      for (const slot of parts)
        for (const row of slot.groups!) mergeStats(merged, JSON.stringify(row.dimensions), row)
      if (merged.size > plan.maxGroups) return false
      day.groups = [...merged.values()]
      await publish(plan, [day], stats)
    }
    if (!(await fill(plan, list, stats))) return false
    if (consume) for (const slot of list) if (!consume(slot.start, slot.groups!)) return false
    start = next
  }
  return true
}
