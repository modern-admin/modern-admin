import { describe, expect, it } from 'bun:test'
import { CsvParseError, exportCsvCell, parseCsv } from '../src/data-transfer.js'

describe('CSV transfer', () => {
  it('parses a BOM, multiline values and escaped quotes with physical row numbers', () => {
    expect(
      parseCsv(
        '\uFEFFemail;name\r\nada@example.test;"Ada ""A""\r\nLovelace"\r\n\r\nbob@example.test;',
        ';',
      ),
    ).toEqual([
      { line: 1, cells: ['email', 'name'] },
      { line: 2, cells: ['ada@example.test', 'Ada "A"\r\nLovelace'] },
      { line: 5, cells: ['bob@example.test', ''] },
    ])
  })

  it('rejects invalid quote boundaries and retains quoted empty fields', () => {
    expect(() => parseCsv('name\n"unclosed', ',')).toThrow(CsvParseError)
    expect(() => parseCsv('name\n"value"suffix', ',')).toThrow(CsvParseError)
    expect(parseCsv('name\n""\n', ',')).toEqual([
      { line: 1, cells: ['name'] },
      { line: 2, cells: [''] },
    ])
  })

  it('escapes spreadsheet formulas without coercing typed numeric values', () => {
    expect(exportCsvCell(' =SUM(1,2)')).toBe('"\' =SUM(1,2)"')
    expect(exportCsvCell(-42)).toBe('-42')
    expect(exportCsvCell('a,b')).toBe('"a,b"')
  })
})
