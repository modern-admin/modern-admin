import type { CalendarWindow } from '@modern-admin/core'

export function dateKey(date: Date, utc = false): string {
  const year = utc ? date.getUTCFullYear() : date.getFullYear()
  const month = (utc ? date.getUTCMonth() : date.getMonth()) + 1
  const day = utc ? date.getUTCDate() : date.getDate()
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

export function monthStart(month: string, offset = 0, utc = false): Date {
  const [year, part] = month.split('-').map(Number)
  const date = new Date(0)
  if (utc) date.setUTCFullYear(year!, part! - 1 + offset, 1)
  else {
    date.setHours(0, 0, 0, 0)
    date.setFullYear(year!, part! - 1 + offset, 1)
  }
  return date
}

export function calendarWindow(month: string, dateOnly: boolean): CalendarWindow {
  return {
    from: monthStart(month, 0, dateOnly).toISOString(),
    until: monthStart(month, 1, dateOnly).toISOString(),
  }
}

export function calendarDay(value: unknown, dateOnly: boolean): string | undefined {
  if (typeof value !== 'string' && !(value instanceof Date)) return undefined
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value
  const date = value instanceof Date ? value : new Date(value)
  if (!Number.isFinite(date.getTime())) return undefined
  return dateKey(date, dateOnly)
}

export function monthGrid(month: string, weekStartsOn: number): Date[] {
  const first = monthStart(month)
  const leading = (first.getDay() - weekStartsOn + 7) % 7
  const last = monthStart(month, 1)
  last.setDate(0)
  const size = Math.ceil((leading + last.getDate()) / 7) * 7
  return Array.from({ length: size }, (_, i) => {
    const day = new Date(first)
    day.setDate(1 - leading + i)
    return day
  })
}
