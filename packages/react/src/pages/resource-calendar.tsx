import * as React from 'react'
import {
  Badge,
  Button,
  ButtonGroup,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  dateFnsLocale,
  cn,
} from '@modern-admin/ui'
import { CalendarDays, ChevronLeft, ChevronRight, Clock3 } from 'lucide-react'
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
  const dayButtons = React.useRef(new Map<string, HTMLButtonElement>())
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
  const active = selected.startsWith(month + '-')
    ? selected
    : today.startsWith(month + '-')
      ? today
      : ([...groups.keys()].sort()[0] ?? dateKey(first))
  const activeDate = days.find((day) => dateKey(day) === active) ?? first
  const activeRecords = groups.get(active) ?? []
  const number = new Intl.NumberFormat(locale)

  function moveFocus(event: React.KeyboardEvent<HTMLButtonElement>, day: Date) {
    const offsets: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
    }
    const offset = offsets[event.key]
    if (offset === undefined) return
    const next = new Date(day)
    next.setDate(next.getDate() + offset)
    const key = dateKey(next)
    const button = dayButtons.current.get(key)
    if (!button) return
    event.preventDefault()
    setSelected(key)
    button.focus()
  }

  function go(offset: number) {
    const next = dateKey(monthStart(month, offset)).slice(0, 7)
    if (/^(?!0000)\d{4}-(0[1-9]|1[0-2])$/.test(next)) onMonthChange(next)
  }

  return (
    <div className="@container flex min-w-0 flex-col gap-3">
      <div className="grid min-w-0 items-start gap-3 @4xl:grid-cols-[minmax(0,1fr)_minmax(14rem,18rem)] @4xl:gap-4">
        <Card className="min-w-0 overflow-hidden shadow-none">
          <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 px-3 py-3 sm:px-4 sm:py-3">
            <CardTitle
              className="flex min-w-0 items-center gap-2 text-base capitalize"
              aria-live="polite"
            >
              <CalendarDays
                aria-hidden="true"
                className="hidden size-4 shrink-0 text-muted-foreground sm:block"
              />
              {monthFormat.format(first)}
            </CardTitle>
            <div className="flex items-center gap-1.5">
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
              <ButtonGroup>
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  className="size-8"
                  aria-label={t('recordViews:previousMonth')}
                  onClick={() => go(-1)}
                >
                  <ChevronLeft />
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  className="size-8"
                  aria-label={t('recordViews:nextMonth')}
                  onClick={() => go(1)}
                >
                  <ChevronRight />
                </Button>
              </ButtonGroup>
            </div>
          </CardHeader>
          <CardContent className="p-0 sm:p-0">
            <div
              className="grid grid-cols-7 border-t border-border"
              aria-label={t('recordViews:calendar')}
              role="group"
            >
              {days.slice(0, 7).map((day) => (
                <span
                  key={dateKey(day)}
                  className="truncate border-b border-border bg-muted/40 px-1 py-2 text-center text-xs font-medium text-muted-foreground"
                >
                  {weekdayFormat.format(day)}
                </span>
              ))}
              {days.map((day) => {
                const key = dateKey(day)
                const inMonth = key.startsWith(month + '-')
                const events = groups.get(key) ?? []
                const cell =
                  'min-h-12 min-w-0 border-r border-b border-border p-1.5 text-xs [&:nth-child(7n)]:border-r-0 @2xl:min-h-20 @2xl:p-2'
                if (!inMonth) {
                  return (
                    <span
                      aria-hidden="true"
                      key={key}
                      className={cn(cell, 'bg-muted/25 text-muted-foreground')}
                    >
                      {number.format(day.getDate())}
                    </span>
                  )
                }
                return (
                  <button
                    type="button"
                    key={key}
                    ref={(node) => {
                      if (node) dayButtons.current.set(key, node)
                      else dayButtons.current.delete(key)
                    }}
                    tabIndex={key === active ? 0 : -1}
                    className={cn(
                      cell,
                      'flex flex-col gap-1 text-left transition-colors hover:bg-muted/70 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring',
                      key === active && 'bg-accent ring-1 ring-inset ring-primary/40',
                    )}
                    aria-current={key === today ? 'date' : undefined}
                    aria-pressed={key === active}
                    aria-label={t('recordViews:calendarDay', {
                      date: dateFormat.format(day),
                      count: events.length,
                    })}
                    onKeyDown={(event) => moveFocus(event, day)}
                    onClick={() => setSelected(key)}
                  >
                    <span className="flex w-full items-center justify-between gap-0.5">
                      <span
                        className={cn(
                          'inline-flex min-w-5 items-center justify-center rounded-full leading-5 tabular-nums',
                          key === today
                            ? 'bg-primary font-semibold text-primary-foreground'
                            : 'font-medium',
                        )}
                      >
                        {number.format(day.getDate())}
                      </span>
                      {events.length > 0 && (
                        <span className="hidden rounded-full bg-muted px-1.5 tabular-nums text-muted-foreground @xl:inline">
                          {number.format(events.length)}
                        </span>
                      )}
                    </span>
                    {events.length > 0 && (
                      <span
                        className="ml-1 inline-flex size-1.5 rounded-full bg-chart-4 @2xl:hidden"
                        aria-hidden="true"
                      />
                    )}
                    {events.slice(0, 2).map((record) => (
                      <span
                        key={record.id}
                        className="hidden w-full truncate rounded-sm bg-muted px-1.5 py-0.5 text-foreground @2xl:block"
                      >
                        {record.title || record.id}
                      </span>
                    ))}
                  </button>
                )
              })}
            </div>
          </CardContent>
        </Card>
        <Card
          className="min-w-0 shadow-none"
          role="region"
          aria-label={dateFormat.format(activeDate)}
        >
          <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-3 sm:px-4 sm:py-3">
            <CardTitle asChild>
              <h4 className="text-sm capitalize">{dateFormat.format(activeDate)}</h4>
            </CardTitle>
            {!result.pending && (
              <Badge variant="secondary" className="tabular-nums">
                {activeRecords.length}
              </Badge>
            )}
          </CardHeader>
          <CardContent className="px-3 pb-3 pt-0 sm:px-4 sm:pb-3">
            {!result.pending && !activeRecords.length ? (
              <p className="py-4 text-sm text-muted-foreground">{t('recordViews:noEvents')}</p>
            ) : (
              <ul className="divide-y divide-border">
                {activeRecords.map((record) => {
                  const value = record.params[dateProperty]
                  const at =
                    typeof value === 'string' && value.includes('T') ? new Date(value) : undefined
                  return (
                    <li key={record.id} className="flex min-w-0 items-start gap-2 py-2.5 text-sm">
                      <span
                        className="mt-1.5 size-2 shrink-0 rounded-full bg-chart-4"
                        aria-hidden="true"
                      />
                      <div className="flex min-w-0 flex-col gap-0.5">
                        <ViewRecordTitle resource={resource} record={record} />
                        {!dateOnly && at && Number.isFinite(at.getTime()) && (
                          <span className="flex items-center gap-1 text-xs tabular-nums text-muted-foreground">
                            <Clock3 className="size-3" aria-hidden="true" />
                            {timeFormat.format(at)}
                          </span>
                        )}
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
      <ViewRecordsFeedback result={result} />
    </div>
  )
}
