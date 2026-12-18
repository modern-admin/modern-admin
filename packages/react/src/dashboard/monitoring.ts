import {
  isSampleMetric,
  subdayMillis,
  type ChartDef,
  type ChartThresholds,
  type ChartVisualisation,
  type TimeRangePreset,
} from '@modern-admin/core'
import type { DisplayPoint } from './time-series.js'

export const isHistory = (
  kind: ChartVisualisation,
): kind is 'statusHistory' | 'stateTimeline' | 'heatmap' =>
  kind === 'stateTimeline' || kind === 'statusHistory' || kind === 'heatmap'

export const historyColors: ChartThresholds = {
  base: '#f06568',
  steps: [{ from: 1, color: '#4bd889' }],
}

export const availabilityColors: ChartThresholds = {
  base: '#dc4848',
  steps: [{ from: 1, color: '#16966a' }],
}

export function thresholdColor(
  value: number,
  thresholds: ChartThresholds | undefined,
  fallback: string,
): string {
  if (!thresholds) return fallback
  let color = thresholds.base
  for (const step of thresholds.steps) {
    if (value < step.from) break
    color = step.color
  }
  return color
}

export interface Segment {
  start: number
  end: number
  low: number | null
  high: number | null
  color: string
}

/** A timeline merges adjacent cells of the same state, never across missing samples. */
export function stateSegments(
  points: readonly DisplayPoint[],
  timeline: boolean,
  colorFor: (value: number) => string,
): Segment[] {
  const segments: Segment[] = []
  for (const [i, { value }] of points.entries()) {
    const color = value == null ? '' : colorFor(value)
    const previous = segments.at(-1)
    if (timeline && previous && previous.color === color) {
      previous.end = i + 1
      if (value != null) {
        previous.low = Math.min(previous.low!, value)
        previous.high = Math.max(previous.high!, value)
      }
    } else segments.push({ start: i, end: i + 1, low: value, high: value, color })
  }
  return segments
}

export function defaultMissing(chart: Pick<ChartDef, 'metric' | 'visualisation' | 'step'>) {
  const additive = chart.metric === 'count' || chart.metric === 'sum'
  return isHistory(chart.visualisation) ||
    isSampleMetric(chart.metric) ||
    (!additive && subdayMillis(chart.step))
    ? 'gap'
    : 'zero'
}

export function preferredStep(preset: TimeRangePreset) {
  switch (preset) {
    case '1m':
      return 'second'
    case '15m':
    case '1h':
      return 'minute'
    case '6h':
      return '5m'
    case '24h':
      return '15m'
    default:
      return 'day'
  }
}
