import type { BaseResource, TimeSeriesQuery } from '../adapters'
import { rollingRanges, type ChartDef } from '../dashboard/store.js'
import { stableStringify } from '../diff'
import { Filter } from '../filter/filter.js'
import { coerceScalar } from '../adapters/filter-coerce.js'
import { DAY, HOUR, type RollupDefinition, type RollupOptions, type RollupStats } from './rollup.js'

export interface Definition extends RollupDefinition {
  start: number
  end: number
  hourly?: boolean
}
export const mergeable = (q: Pick<TimeSeriesQuery, 'step' | 'metric'>) =>
  ['count', 'sum', 'avg', 'min', 'max'].includes(q.metric) &&
  ['hour', 'day', 'week', 'month', 'year', 'all'].includes(q.step)

function reusableDimension(resource: BaseResource, path: string) {
  const property = resource.property(path)
  return (
    property?.isStored() &&
    !property.isArray() &&
    ['boolean', 'enum', 'reference', 'uuid', 'number'].includes(property.type())
  )
}

function covers(a: RollupDefinition, b: RollupDefinition) {
  return (
    a.dateField === b.dateField &&
    (!b.field || a.field === b.field) &&
    b.dimensions.every((d) => a.dimensions.includes(d)) &&
    stableStringify(a.filters) === stableStringify(b.filters)
  )
}

export function definitions(
  resource: BaseResource,
  opt: RollupOptions,
  charts: ChartDef[],
  now: number,
) {
  const plans: Definition[] = []
  const end = Math.floor(now / DAY) * DAY + DAY
  const add = (def: Definition) => {
    const fields = [def.dateField, ...def.dimensions, ...Object.keys(def.filters)]
    if (def.field) fields.push(def.field)
    if (
      fields.some(
        (path) => !resource.property(path)?.isStored() || resource.property(path)?.isArray(),
      )
    )
      return
    if (!['datetime', 'date'].includes(resource.property(def.dateField)!.type())) return
    if (
      def.field &&
      !['number', 'float', 'currency', 'money', 'boolean'].includes(
        resource.property(def.field)!.type(),
      )
    )
      return
    def.dimensions = [...new Set(def.dimensions)].sort()
    if (def.dimensions.length > 8) return
    const index = plans.findIndex((p) => covers(p, def) || covers(def, p))
    if (index >= 0) {
      const other = plans[index]!
      plans[index] = {
        ...(covers(other, def) ? other : def),
        hourly: def.hourly || other.hourly,
        start: Math.min(other.start, def.start),
        end: Math.max(other.end, def.end),
      }
    } else if (plans.length < (opt.maxDefinitions ?? 32)) plans.push(def)
  }
  for (const entry of opt.precompute ?? []) {
    for (const metric of entry.metrics) {
      add({
        dateField: entry.dateField,
        dimensions: entry.dimensions ?? [],
        filters: new Filter(entry.filters, resource).toJSON(),
        ...('field' in metric ? { field: metric.field } : {}),
        start: end - (opt.refresh?.backfillDays ?? 90) * DAY,
        end,
      })
    }
  }
  if (opt.mode === 'manual') return plans
  for (const c of charts) {
    if (c.resource !== resource.decorate().id || !mergeable(c)) continue
    const dimensions = c.groupBy ? [c.groupBy] : []
    for (const path of c.quickFilters) if (reusableDimension(resource, path)) dimensions.push(path)
    const filter = new Filter(c.filters, resource)
    const filters = filter.toJSON()
    for (const el of Object.values(filter.filters)) {
      if (
        reusableDimension(resource, el.path) &&
        (el.operator === 'eq' || el.operator === 'in' || el.operator == null) &&
        el.value != null &&
        (typeof el.value !== 'object' || Array.isArray(el.value))
      ) {
        dimensions.push(el.path)
        delete filters[el.path]
      }
    }
    const range = c.timeRange
    const days =
      ({ '7d': 7, '30d': 30, '90d': 90, '1y': 365, all: 3650 } as Record<string, number>)[
        range.preset
      ] ?? 1
    let from = range.preset === 'custom' ? Date.parse(range.from) : end - days * DAY
    const until = range.preset === 'custom' ? Date.parse(range.to) + DAY : end
    const duration = rollingRanges[range.preset as keyof typeof rollingRanges]
    if (duration)
      from =
        Math.floor(
          (now - duration * 1000 * (c.comparePrevious || c.step === 'all' ? 2 : 1)) / HOUR,
        ) * HOUR
    else if (c.comparePrevious || c.step === 'all') from -= until - from
    add({
      dateField: c.dateField,
      dimensions,
      filters,
      hourly: c.step === 'hour',
      ...(c.metric === 'count' ? {} : { field: c.field }),
      start: from,
      end: until,
    })
  }
  return plans
}

export function matchDefinition(
  resource: BaseResource,
  def: RollupDefinition,
  query: TimeSeriesQuery,
  filter: Filter,
) {
  if (
    def.dateField !== query.dateField ||
    (query.metric !== 'count' && query.field !== def.field) ||
    (query.groupBy && !def.dimensions.includes(query.groupBy))
  )
    return
  const filters = filter.toJSON()
  for (const [key, value] of Object.entries(def.filters)) {
    if (stableStringify(value) !== stableStringify(filters[key])) return
    delete filters[key]
  }
  const tests: Array<{ index: number; values: Set<string> }> = []
  for (const key of Object.keys(filters)) {
    const index = def.dimensions.indexOf(key)
    const el = filter.get(key)
    if (
      index < 0 ||
      !el ||
      !reusableDimension(resource, key) ||
      (el.operator !== null && el.operator !== 'eq' && el.operator !== 'in')
    )
      return
    const raw = Array.isArray(el.value) ? el.value : [el.value]
    if (!raw.length || raw.some((v) => v == null || typeof v === 'object')) return
    tests.push({ index, values: new Set(raw.map((v) => String(coerceScalar(v, el.property)))) })
  }
  return (row: RollupStats) =>
    tests.every(({ index, values }) => {
      const value = row.dimensions[index]
      return value != null && values.has(value)
    })
}
