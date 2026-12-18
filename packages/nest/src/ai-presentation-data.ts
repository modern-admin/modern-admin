import type { AssistantBlock } from '@modern-admin/core'
import { z } from 'zod'

const column = z.string().min(1).max(128)
const source = {
  title: z.string().trim().min(1).max(120),
  sourceId: z.uuid().describe('From a successful query in this turn'),
}
export const assistantDataRequestZ = z.discriminatedUnion('kind', [
  z.strictObject({
    ...source,
    kind: z.literal('metric'),
    column: column.optional().describe('Omit for list total. Otherwise read a numeric cell.'),
    row: z.number().int().min(0).optional().describe('Zero-based, default 0'),
  }),
  z.strictObject({ ...source, kind: z.literal('table'), columns: z.array(column).min(1).max(6) }),
  z.strictObject({
    ...source,
    kind: z.literal('chart'),
    style: z.enum(['bar', 'line', 'area']),
    x: column,
    y: z.array(column).min(1).max(5),
  }),
])
type Row = Record<string, unknown>
export interface AssistantDataSource {
  name: string
  rows: Row[]
  total?: number
  partial: boolean
}
export const cell = (row: Row, path: string) => (Object.hasOwn(row, path) ? row[path] : undefined)
export const scalar = (value: unknown) =>
  typeof value === 'string' || typeof value === 'boolean' || Number.isFinite(value)

function numeric(value: unknown) {
  // SQL bigint columns arrive as strings. Never round them into a different count.
  if (
    typeof value !== 'number' &&
    !(typeof value === 'string' && /^-?\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(value))
  )
    return null
  const n = Number(value)
  return Number.isFinite(n) && (!Number.isInteger(n) || Number.isSafeInteger(n)) ? n : null
}

export function materializeAssistantData(
  block: z.infer<typeof assistantDataRequestZ>,
  data: AssistantDataSource,
  tableLimit = 25,
): Extract<AssistantBlock, { kind: 'metric' | 'chart' | 'table' }> | undefined {
  const { kind, title } = block
  const source = data.name
  if (kind === 'metric') {
    const value = block.column
      ? numeric(cell(data.rows[block.row ?? 0] ?? {}, block.column))
      : numeric(data.total)
    if (value == null || (!block.column && block.row !== undefined)) return
    return { kind, title, source, value }
  }
  if (!data.rows.length) return
  if (kind === 'table') {
    const { columns } = block
    if (
      new Set(columns).size !== columns.length ||
      columns.some((name) => !data.rows.some((row) => scalar(cell(row, name))))
    )
      return
    const rows = data.rows.slice(0, tableLimit).map((row) =>
      columns.map((name) => {
        const v = cell(row, name)
        if (typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v))) return v
        if (typeof v === 'string') return v.length > 300 ? v.slice(0, 299) + '…' : v
        return null
      }),
    )
    return {
      kind,
      title,
      source,
      columns,
      rows,
      partial: data.partial || rows.length < data.rows.length,
    }
  }
  const { x, y, style } = block
  if (new Set(y).size !== y.length || y.includes(x)) return
  const labels: string[] = []
  const series = y.map((label) => ({ label, values: [] as (number | null)[] }))
  for (const row of data.rows) {
    const tick = cell(row, x)
    if (typeof tick !== 'string' && typeof tick !== 'number') return
    labels.push(String(tick).slice(0, 120))
    for (const entry of series) {
      const raw = cell(row, entry.label)
      const n = numeric(raw)
      if (n === null && raw != null) return
      entry.values.push(n)
    }
  }
  if (series.some((s) => s.values.every((n) => n === null))) return
  return { kind, title, source, style, labels, series, partial: data.partial }
}
