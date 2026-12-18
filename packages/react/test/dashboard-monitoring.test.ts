import { describe, expect, it } from 'bun:test'
import { chartThresholdsZ, refreshSecondsZ, truncateDate } from '@modern-admin/core'
import { resolveRange } from '../src/use-dashboard-charts.js'
import { serverPreviousRangeOf } from '../src/dashboard/compare.js'
import { alignPoints, chartStep, generateBuckets } from '../src/dashboard/time-series.js'
import {
  availabilityColors,
  defaultMissing,
  preferredStep,
  stateSegments,
  thresholdColor,
} from '../src/dashboard/monitoring.js'
import { makeValueFormatter, transformSeries } from '../src/dashboard/value-format.js'

describe('monitoring windows', () => {
  it('uses disjoint inclusive millisecond windows across midnight and aligns UTC buckets with the adapter', () => {
    const range = resolveRange({ preset: '15m' }, new Date('2026-03-01T00:02:09.567Z'))
    expect(range.from).toBe('2026-02-28T23:47:09.568Z')
    expect(serverPreviousRangeOf(range)).toEqual({
      from: '2026-02-28T23:32:09.568Z',
      to: '2026-02-28T23:47:09.567Z',
    })
    const buckets = generateBuckets(range.from, range.to, '5m')
    expect(buckets).toHaveLength(4)
    expect(buckets[0]).toBe(truncateDate(new Date(range.from), '5m'))
    expect(buckets.at(-1)).toBe('2026-03-01T00:00:00.000Z')
  })
  it('keeps second resolution for one minute and limits large queries', () => {
    expect(preferredStep('1m')).toBe('second')
    expect(chartStep('second', resolveRange({ preset: '1m' }))).toBe('second')
    expect(chartStep('second', resolveRange({ preset: '24h' }))).toBe('5m')
    expect(chartStep('minute', resolveRange({ preset: 'all' }))).toBe('month')
    expect(refreshSecondsZ.safeParse(1).success).toBe(false)
  })
})
describe('monitoring values', () => {
  const raw = {
    key: 'a',
    points: [
      { date: 'b', value: 1 },
      { date: 'd', value: 0 },
    ],
  }
  const buckets = ['a', 'b', 'c', 'd', 'e']
  it('fills missing counts and sums at minute, hour and day resolution by default', () => {
    for (const step of ['5m', 'minute', 'hour', 'day'] as const) {
      for (const metric of ['count', 'sum'] as const) {
        const missing = defaultMissing({ metric, visualisation: 'area', step })
        expect(alignPoints(raw, buckets, missing).map((p) => p.value)).toEqual([0, 1, 0, 0, 0])
      }
    }
    expect(defaultMissing({ metric: 'avg', visualisation: 'line', step: 'minute' })).toBe('gap')
    expect(defaultMissing({ metric: 'last', visualisation: 'line', step: 'minute' })).toBe('gap')
    expect(defaultMissing({ metric: 'count', visualisation: 'heatmap', step: 'hour' })).toBe('gap')
  })
  it('keeps zeroes distinct from gaps and only carries observed values forward', () => {
    const points = alignPoints(raw, buckets, 'gap')
    expect(
      transformSeries([{ points }], [{ op: 'add', value: 1 }])[0]!.points.map((p) => p.value),
    ).toEqual([null, 2, null, 1, null])
    expect(alignPoints(raw, buckets, 'previous').map((p) => p.value)).toEqual([null, 1, 1, 0, 0])
    expect(alignPoints(raw, buckets, 'zero').map((p) => p.value)).toEqual([0, 1, 0, 0, 0])
  })
  it('merges states by inclusive threshold without bridging a gap', () => {
    const points = [1, 1.1, null, 1, 0, 0.5].map((value, i) => ({ date: String(i), value }))
    const color = (v: number) => thresholdColor(v, availabilityColors, '')
    expect(stateSegments(points, false, color)).toHaveLength(6)
    const timeline = stateSegments(points, true, color)
    expect(timeline.map((c) => [c.start, c.end])).toEqual([
      [0, 2],
      [2, 3],
      [3, 4],
      [4, 6],
    ])
    expect(timeline[0]).toMatchObject({ low: 1, high: 1.1, color: '#16966a' })
    expect(timeline[3]?.color).toBe(availabilityColors.base)
    expect(
      chartThresholdsZ.safeParse({
        ...availabilityColors,
        steps: [...availabilityColors.steps, ...availabilityColors.steps],
      }).success,
    ).toBe(false)
  })
  it('displays uptime as days, hours, minutes and seconds', () => {
    const duration = makeValueFormatter({ style: 'duration' })
    expect(duration(90061)).toBe('1 day 1 hr 1 min 1 sec')
    expect(duration(0)).toBe('0 sec')
  })
})
