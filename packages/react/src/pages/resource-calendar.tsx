import * as React from 'react'
import { Button, dateFnsLocale, cn } from '@modern-admin/ui'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useI18n } from '../i18n.js'
import type { ListQuery, RecordJSON, ResourceJSON } from '../types.js'
import {
  calendarDay,
  calendarWindow,
  dateKey,
  monthGrid,
  monthStart,
} from './resource-calendar-dates.js'
import { useViewRecords, ViewRecordTitle, ViewRecordsFeedback } from './resource-view-records.js'

export function ResourceCalendar({
  resource,
  dateProperty,
  month,
  onMonthChange,
  query,
}: {
  resource: ResourceJSON
  dateProperty: string
  month: string
  onMonthChange(month: string): void
  query: ListQuery
}): React.ReactElement {
  const { locale, t } = useI18n()
  const property = resource.properties.find(({ path }) => path === dateProperty)
  const dateOnly = property?.type === 'date'
  const result = useViewRecords(resource.id, {
    ...query,
    presentation: 'calendar',
    calendarWindow: calendarWindow(month, dateOnly),
  })
  const today = dateKey(new Date())
  const first = monthStart(month)
  const days = monthGrid(month, dateFnsLocale(locale)?.options?.weekStartsOn ?? 0)
  const [selected, setSelected] = React.useState('')
  const active = selected.startsWith(month + '-')
    ? selected
    : today.startsWith(month + '-')
      ? today
      : dateKey(first)
  const monthFormat = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' })
  const weekdayFormat = new Intl.DateTimeFormat(locale, { weekday: 'short' })
  const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: 'full' })
  const timeFormat = new Intl.DateTimeFormat(locale, { timeStyle: 'short' })
  const groups = new Map<string, RecordJSON[]>()
  for (const record of result.records) {
    const day = calendarDay(record.params[dateProperty], dateOnly)
    if (!day?.startsWith(month + '-')) continue
    const records = groups.get(day) ?? []
    records.push(record)
    groups.set(day, records)
  }
  const activeDate = days.find((day) => dateKey(day) === active) ?? first

  function go(offset: number) {
    const next = dateKey(monthStart(month, offset)).slice(0, 7)
    if (/^(?!0000)\d{4}-(0[1-9]|1[0-2])$/.test(next)) onMonthChange(next)
  }

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold capitalize" aria-live="polite">
          {monthFormat.format(first)}
        </h3>
        <div className="flex items-center gap-1">
          <Button
            type="button"
            size="icon"
            variant="outline"
            aria-label={t('recordViews:previousMonth')}
            onClick={() => go(-1)}
          >
            <ChevronLeft />
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              setSelected(today)
              onMonthChange(today.slice(0, 7))
            }}
          >
            {t('recordViews:today')}
          </Button>
          <Button
            type="button"
            size="icon"
            variant="outline"
            aria-label={t('recordViews:nextMonth')}
            onClick={() => go(1)}
          >
            <ChevronRight />
          </Button>
        </div>
      </div>
      <div
        className="grid grid-cols-7 border-b border-l border-border"
        aria-label={t('recordViews:calendar')}
        role="group"
      >
        {days.slice(0, 7).map((day) => (
          <span
            key={dateKey(day)}
            className="truncate border-r border-t border-border p-1 text-center text-xs text-muted-foreground sm:p-2"
          >
            {weekdayFormat.format(day)}
          </span>
        ))}
        {days.map((day) => {
          const key = dateKey(day)
          const inMonth = key.startsWith(month + '-')
          const events = groups.get(key) ?? []
          if (!inMonth) {
            return (
              <span
                aria-hidden="true"
                key={key}
                className="min-w-0 border-r border-t border-border p-1 text-xs text-muted-foreground sm:min-h-20 sm:p-2"
              >
                {day.getDate()}
              </span>
            )
          }
          return (
            <button
              type="button"
              key={key}
              className={cn(
                'flex min-h-11 min-w-0 flex-col gap-1 border-r border-t border-border p-1 text-left text-xs hover:bg-accent focus-visible:outline-ring sm:min-h-20 sm:p-2',
                key === active && 'bg-accent',
              )}
              aria-current={key === today ? 'date' : undefined}
              aria-pressed={key === active}
              aria-label={t('recordViews:calendarDay', {
                date: dateFormat.format(day),
                count: events.length,
              })}
              onClick={() => setSelected(key)}
            >
              <span className="flex w-full flex-wrap items-center justify-between gap-0.5">
                <span className="font-medium">{day.getDate()}</span>
                {events.length > 0 && (
                  <span className="text-muted-foreground">{events.length}</span>
                )}
              </span>
              {events.slice(0, 2).map((record) => (
                <span key={record.id} className="hidden w-full truncate sm:block">
                  {record.title || record.id}
                </span>
              ))}
            </button>
          )
        })}
      </div>
      <section className="flex flex-col gap-2" aria-label={dateFormat.format(activeDate)}>
        <h4 className="text-sm font-semibold capitalize">{dateFormat.format(activeDate)}</h4>
        {!result.pending && !groups.get(active)?.length && (
          <p className="text-sm text-muted-foreground">{t('recordViews:noEvents')}</p>
        )}
        <ul className="flex flex-col gap-1">
          {(groups.get(active) ?? []).map((record) => {
            const value = record.params[dateProperty]
            const at =
              typeof value === 'string' && value.includes('T') ? new Date(value) : undefined
            return (
              <li
                key={record.id}
                className="flex items-center gap-3 rounded-md border border-border p-2 text-sm"
              >
                {!dateOnly && at && Number.isFinite(at.getTime()) && (
                  <span className="shrink-0 text-muted-foreground">{timeFormat.format(at)}</span>
                )}
                <ViewRecordTitle resource={resource} record={record} />
              </li>
            )
          })}
        </ul>
      </section>
      <ViewRecordsFeedback result={result} />
    </div>
  )
}
