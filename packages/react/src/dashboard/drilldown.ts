import {
  filterCriterionZ,
  parseDateValue,
  parseOperatorValue,
  type FilterInput,
  type FilterMap,
} from '@modern-admin/core'
import type { TimeSeriesQuery, TimeSeriesStep } from '../client.js'
import type { PropertyJSON } from '../types.js'
import { nextBucket } from './time-series.js'

interface DateBounds {
  from?: number
  to?: number
}

function filterBounds(input: FilterInput): DateBounds | undefined {
  const parsed = filterCriterionZ.safeParse(input)
  let from: string | undefined
  let to: string | undefined
  if (parsed.success && parsed.data.operator === 'between') {
    from = parsed.data.from
    to = parsed.data.to
  } else if (typeof input === 'string') {
    const { operator, value } = parseOperatorValue(input)
    if (operator !== 'between') return undefined
    const bounds = value.split(',', 2)
    from = bounds[0]
    to = bounds[1]
  } else if (
    input &&
    typeof input === 'object' &&
    !Array.isArray(input) &&
    !('operator' in input)
  ) {
    from = input.from
    to = input.to
  } else {
    return undefined
  }
  // Date-only upper bounds are expanded differently by list adapters.
  if (to && /^\d{4}-\d{2}-\d{2}$/.test(to)) return undefined
  const lower = from ? +parseDateValue(from) : undefined
  const upper = to ? +parseDateValue(to) : undefined
  if (Number.isNaN(lower) || Number.isNaN(upper)) return undefined
  return { from: lower, to: upper }
}

/** Reproduce a plotted count in the normal resource list. */
export function drilldownFilters(
  query: Pick<TimeSeriesQuery, 'dateField' | 'groupBy' | 'filters'>,
  window: { from: string; to: string },
  step: Exclude<TimeSeriesStep, 'all'>,
  date: string,
  key: string,
  group: Pick<PropertyJSON, 'type' | 'isArray'> | undefined,
): FilterMap | undefined {
  const bucket = new Date(date)
  const windowEnd = Date.parse(window.to) + (window.to.includes('T') ? 0 : 86_400_000 - 1)
  let from = Math.max(+bucket, Date.parse(window.from))
  let to = Math.min(+nextBucket(bucket, step) - 1, windowEnd)
  const filters = { ...query.filters }
  const dateFilter = filters[query.dateField]
  if (dateFilter != null && dateFilter !== '') {
    const bounds = filterBounds(dateFilter)
    if (!bounds) return undefined
    from = Math.max(from, bounds.from ?? from)
    to = Math.min(to, bounds.to ?? to)
  }
  if (!(from <= to)) return undefined
  filters[query.dateField] = {
    operator: 'between',
    from: new Date(from).toISOString(),
    to: new Date(to).toISOString(),
  }

  if (query.groupBy) {
    if (!group || group.isArray || key === '__other__' || key === '__total__') return undefined
    const original = filters[query.groupBy]
    if (original != null && original !== '') {
      const parsed = filterCriterionZ.safeParse(original)
      if (!parsed.success || parsed.data.operator !== 'in' || key === '__null__') return undefined
      if (!parsed.data.values.some((value) => String(value) === key)) return undefined
    }
    if (key === '__null__') {
      // The list's empty operator also matches empty strings on text columns.
      if (!['boolean', 'enum', 'number', 'float', 'reference', 'uuid'].includes(group.type))
        return undefined
      filters[query.groupBy] = { operator: 'empty' }
    } else {
      // Single-element membership uses database equality, including for strings
      // with case differences, wildcards, commas or operator-like prefixes.
      filters[query.groupBy] = { operator: 'in', values: [key] }
    }
  }
  return filters
}
