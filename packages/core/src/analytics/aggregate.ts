import type { TimeSeriesQuery, TimeSeriesSeries } from '../adapters'
import { isoDate, truncateDate, stringifyKey } from '../adapters/time-series.js'
import type { RollupStats } from './rollup.js'

export function mergeStats(map: Map<string, RollupStats>, key: string, row: RollupStats) {
  const found = map.get(key)
  if (!found) {
    map.set(key, { ...row })
    return
  }
  found.count += row.count
  found.nonNullCount += row.nonNullCount
  found.sum += row.sum
  if (row.min != null && (found.min == null || row.min < found.min)) found.min = row.min
  if (row.max != null && (found.max == null || row.max > found.max)) found.max = row.max
}

function value(row: RollupStats, metric: TimeSeriesQuery['metric']): number {
  switch (metric) {
    case 'count':
      return row.count
    case 'sum':
      return row.sum
    case 'avg':
      return row.sum / row.nonNullCount
    case 'min':
      return row.min!
    case 'max':
      return row.max!
    default:
      throw new Error('Metric cannot be merged from rollups')
  }
}

/** Preserve every group until ranking over the entire requested window. */
export class RollupAccumulator {
  private readonly series = new Map<string, Map<string, RollupStats>>()
  private readonly groupIndex: number
  constructor(
    private readonly query: TimeSeriesQuery,
    dimensions: string[],
    private readonly matches: (group: RollupStats) => boolean,
    private readonly limit: number,
  ) {
    this.groupIndex = query.groupBy ? dimensions.indexOf(query.groupBy) : -1
  }
  add(start: number, groups: RollupStats[]) {
    const q = this.query
    const bucket = q.step === 'all' ? isoDate(q.from) : truncateDate(new Date(start), q.step)
    for (const row of groups) {
      if (!this.matches(row) || (q.metric !== 'count' && !row.nonNullCount)) continue
      const key =
        this.groupIndex === -1 ? '__total__' : stringifyKey(row.dimensions[this.groupIndex])
      let points = this.series.get(key)
      if (!points) {
        if (this.series.size >= this.limit) return false
        points = new Map()
        this.series.set(key, points)
      }
      mergeStats(points, bucket, row)
    }
    return true
  }
  finish(): TimeSeriesSeries[] {
    const { metric, topN = 10 } = this.query
    const ranked = Array.from(this.series, ([key, points]) => {
      let total = 0
      for (const row of points.values()) total += value(row, metric)
      return { key, points, total }
    }).sort((a, b) => b.total - a.total || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
    const keep = ranked.slice(0, topN)
    const other = new Map<string, RollupStats>()
    for (const { points } of ranked.slice(topN)) {
      for (const [date, row] of points) mergeStats(other, date, row)
    }
    if (other.size) keep.push({ key: '__other__', points: other, total: 0 })
    return keep.map(({ key, points }) => ({
      key,
      points: Array.from(points, ([date, row]) => ({ date, value: value(row, metric) })).sort(
        (a, b) => a.date.localeCompare(b.date),
      ),
    }))
  }
}
