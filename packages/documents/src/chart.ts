import type { AssistantDocumentData } from '@modern-admin/core'
import { escapeHtml } from './escape-html.js'

const palette = [
  'var(--series-1, var(--accent))',
  'var(--series-2, #1d857d)',
  'var(--series-3, #a94668)',
  'var(--series-4, #937230)',
  'var(--series-5, #6c65b8)',
]
const width = 640
const height = 250
const left = 53
const right = 18
const top = 15
const bottom = 36

export function renderChart(
  chart: Extract<AssistantDocumentData, { kind: 'chart' }>,
  locale: string,
): string {
  const values = chart.series.flatMap((series) => series.values.filter((value) => value !== null))
  // Normalize before subtracting so a range spanning very large signed numbers
  // stays finite. Always include a zero baseline for bars and filled areas.
  const scale = Math.max(1, ...values.map(Math.abs))
  const low = Math.min(0, ...values.map((value) => value / scale))
  const high = Math.max(0, ...values.map((value) => value / scale))
  const plotWidth = width - left - right
  const plotHeight = height - top - bottom
  const step = plotWidth / chart.labels.length
  const x = (index: number) => left + step * (index + 0.5)
  const y = (value: number) => top + (1 - (value / scale - low) / (high - low || 1)) * plotHeight
  const baseline = y(0)
  const axesNumber = new Intl.NumberFormat(locale, {
    notation: 'compact',
    maximumFractionDigits: 2,
  })
  const number = new Intl.NumberFormat(locale, { maximumSignificantDigits: 17 })
  const truncate = (label: string) => (label.length > 12 ? label.slice(0, 11) + '…' : label)

  const grid = [...new Set([low, (low + high) / 2, high, 0])]
    .map((normalized) => {
      const value = normalized * scale
      const at = y(value)
      return `<line x1="${left}" y1="${at}" x2="${width - right}" y2="${at}" stroke="currentColor" opacity=".23"/><text x="${left - 6}" y="${at + 4}" text-anchor="end">${escapeHtml(axesNumber.format(value))}</text>`
    })
    .join('')
  const tickEvery = Math.ceil(chart.labels.length / 7)
  const ticks = chart.labels
    .map((label, index) =>
      index % tickEvery === 0
        ? `<text x="${x(index)}" y="${height - 13}" text-anchor="middle">${escapeHtml(truncate(label))}</text>`
        : '',
    )
    .join('')
  const marks = chart.series
    .map((series, seriesIndex) => {
      const color = palette[seriesIndex]!
      const label = (index: number, value: number) =>
        `<title>${escapeHtml(series.label)} · ${escapeHtml(chart.labels[index] ?? '')} · ${escapeHtml(number.format(value))}</title>`
      if (chart.style === 'bar') {
        const barWidth = (step * 0.8) / chart.series.length
        return series.values
          .slice(0, chart.labels.length)
          .map((value, index) => {
            if (value === null) return ''
            const at = y(value)
            const start = x(index) - step * 0.4 + barWidth * seriesIndex
            return `<rect x="${start}" y="${Math.min(at, baseline)}" width="${barWidth * 0.92}" height="${Math.max(0.5, Math.abs(baseline - at))}" fill="${color}">${label(index, value)}</rect>`
          })
          .join('')
      }
      const segments: string[][] = [[]]
      const dots = series.values
        .slice(0, chart.labels.length)
        .map((value, index) => {
          if (value === null) {
            if (segments.at(-1)!.length) segments.push([])
            return ''
          }
          const horizontal = x(index)
          const vertical = y(value)
          segments.at(-1)!.push(`${horizontal},${vertical}`)
          return `<circle cx="${horizontal}" cy="${vertical}" r="${series.values.length > 30 ? 1.8 : 3.2}" fill="${color}">${label(index, value)}</circle>`
        })
        .join('')
      const lines = segments
        .filter((segment) => segment.length > 1)
        .map((segment) => {
          const points = segment.join(' ')
          const area =
            chart.style === 'area'
              ? `<polygon points="${segment[0]!.split(',')[0]},${baseline} ${points} ${segment.at(-1)!.split(',')[0]},${baseline}" fill="${color}" opacity=".17"/>`
              : ''
          return `${area}<polyline points="${points}" fill="none" stroke="${color}" stroke-width="2.5"/>`
        })
        .join('')
      return lines + dots
    })
    .join('')
  const legend = chart.series
    .map(
      (series, index) =>
        `<span><i class="swatch" style="--series:${palette[index]}"></i>${escapeHtml(series.label)}</span>`,
    )
    .join('')
  return `<figure><svg class="chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeHtml(chart.title)}">${grid}${ticks}${marks}</svg><figcaption class="legend">${legend}</figcaption></figure>`
}
