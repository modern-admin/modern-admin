import type { FilterMap } from './filter/filter.js'
export { get as exportColumnValue } from './utils/flat.js'

export const CSV_IMPORT_MAX_BYTES = 2 * 1024 * 1024
export const CSV_IMPORT_MAX_ROWS = 500
export const CSV_IMPORT_MAX_COLUMNS = 100

export type CsvDelimiter = ',' | ';' | '\t'
export type CsvDuplicatePolicy = 'reject' | 'skip' | 'update'
export interface CsvRow {
  line: number
  cells: string[]
}

export class CsvParseError extends Error {
  constructor(public readonly line: number) {
    super('Invalid CSV')
  }
}

/** RFC 4180 quoting with LF, CRLF and CR record separators. */
export function parseCsv(contents: string, delimiter: CsvDelimiter): CsvRow[] {
  const csv = contents.replace(/^\uFEFF/, '')
  const rows: CsvRow[] = []
  let cells: string[] = []
  let cell = ''
  let state: 'plain' | 'quoted' | 'closed' = 'plain'
  let line = 1
  let rowLine = line

  const endCell = () => {
    cells.push(cell)
    if (cells.length > CSV_IMPORT_MAX_COLUMNS) throw new CsvParseError(rowLine)
    cell = ''
    state = 'plain'
  }
  const endRow = () => {
    const hasValue = cells.length > 0 || cell !== '' || state === 'closed'
    endCell()
    if (hasValue) rows.push({ line: rowLine, cells })
    if (rows.length > CSV_IMPORT_MAX_ROWS + 1) throw new CsvParseError(rowLine)
    cells = []
  }

  for (let i = 0; i < csv.length; i++) {
    const char = csv[i]!
    const newline = char === '\r' || char === '\n'
    if (state === 'quoted') {
      if (char === '"') {
        if (csv[i + 1] === '"') {
          cell += '"'
          i++
        } else state = 'closed'
      } else {
        cell += char
        if (char === '\r' || (char === '\n' && csv[i - 1] !== '\r')) line++
      }
    } else if (char === delimiter) {
      endCell()
    } else if (newline) {
      endRow()
      if (char === '\r' && csv[i + 1] === '\n') i++
      rowLine = ++line
    } else if (char === '"' && state === 'plain' && cell === '') {
      state = 'quoted'
    } else {
      if (char === '"' || state === 'closed') throw new CsvParseError(line)
      cell += char
    }
  }

  if (state === 'quoted') throw new CsvParseError(line)
  if (cells.length || cell !== '' || state === 'closed') endRow()
  return rows
}

export function csvCell(value: unknown): string {
  if (value == null) return ''
  const text =
    value instanceof Date
      ? value.toISOString()
      : typeof value === 'object'
        ? JSON.stringify(value)
        : String(value)
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

/** Neutralize cells that spreadsheet applications could evaluate as formulas. */
export function exportCsvCell(value: unknown): string {
  return csvCell(
    typeof value === 'string' && /^(?:\s*[=+\-@]|[\t\r\n])/.test(value) ? "'" + value : value,
  )
}

export interface CsvImportProperty {
  path: string
  label: string
  required: boolean
}

export interface CsvImportOptionsResponse {
  matchBy: string
  properties: CsvImportProperty[]
  canUpdate: boolean
}

export interface CsvImportInput {
  csv: string
  delimiter: CsvDelimiter
  mapping: Array<string | null>
  duplicates: CsvDuplicatePolicy
  lines?: Array<{ line: number; expected?: 'create' | 'update'; target?: CsvImportTarget }>
}

/** The record observed during preview. Required when applying an update. */
export interface CsvImportTarget {
  recordId: string
  version?: string
}

export interface CsvImportIssue {
  field?: string
  key: string
  params?: Record<string, unknown>
  message?: string
}

export interface CsvImportRowResult {
  line: number
  status: 'create' | 'update' | 'created' | 'updated' | 'skipped' | 'error'
  issues: CsvImportIssue[]
  target?: CsvImportTarget
}

export type DataExportFormat = 'csv' | 'json'
export interface DataExportInput {
  format: DataExportFormat
  columns: string[]
  query?: { sortBy?: string; direction?: 'asc' | 'desc'; filters?: FilterMap }
}

export interface DataExportJob {
  id: string
  format: DataExportFormat
  status: 'queued' | 'running' | 'completed' | 'failed' | 'cancelled'
  createdAt: number
  expiresAt?: number
  finishedAt?: number
  attempt?: number
  loaded: number
  total: number
  error?: 'accessChanged' | 'exportTooLarge' | 'exportFailed'
}
