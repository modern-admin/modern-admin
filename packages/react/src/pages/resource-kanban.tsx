import * as React from 'react'
import {
  Avatar,
  AvatarFallback,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  cn,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@modern-admin/ui'
import { ArrowRight, Ellipsis } from 'lucide-react'
import { evaluateShowWhen, type KanbanColumn, type ResourceViews } from '@modern-admin/core'
import { confirmGuard } from '../action-guard.js'
import { isRecordActionAllowed } from '../action-menu.js'
import { useDialogs } from '../dialogs.js'
import { useUpdateRecord } from '../hooks.js'
import { useI18n } from '../i18n.js'
import { useNotify } from '../notify.js'
import { visibleRecordProperties } from '../relations.js'
import type { ListQuery, RecordJSON, ResourceJSON } from '../types.js'
import { useViewRecords, ViewRecordTitle, ViewRecordsFeedback } from './resource-view-records.js'

type KanbanSettings = NonNullable<ResourceViews['kanban']>
const laneTones = ['bg-chart-4', 'bg-chart-2', 'bg-chart-5', 'bg-chart-3', 'bg-chart-1'] as const
const cardText = (record: RecordJSON, field?: string) => {
  const value = field ? record.params[field] : undefined
  return typeof value === 'string' && value.trim() ? value.trim() : undefined
}

const UNASSIGNED = Symbol('unassigned')
const groupKey = (value: unknown) => (value == null ? UNASSIGNED : String(value))

export function ResourceKanban({
  resource,
  settings,
  query,
}: {
  resource: ResourceJSON
  settings: KanbanSettings
  query: ListQuery
}): React.ReactElement {
  const { t } = useI18n()
  const dialogs = useDialogs()
  const notify = useNotify()
  const update = useUpdateRecord(resource.id)
  const result = useViewRecords(resource.id, { ...query, presentation: 'kanban' })
  const [draggedId, setDraggedId] = React.useState<string>()
  const [hovered, setHovered] = React.useState<string>()
  const [moving, setMoving] = React.useState(false)
  const columns = settings.columns ?? []
  const property = resource.properties.find((p) => p.path === settings.groupBy)
  const edit = resource.actions.find(
    (action) => action.actionType === 'record' && action.name === 'edit',
  )
  const writable = Boolean(
    settings.allowMove &&
    edit &&
    property &&
    !property.isDisabled &&
    visibleRecordProperties(resource.properties, 'edit', resource.propertyOrder?.edit).includes(
      property,
    ),
  )
  const groups = new Map<string | symbol, RecordJSON[]>(
    columns.map(({ value }) => [String(value), []]),
  )
  const unassigned: RecordJSON[] = []
  for (const record of result.records) {
    const group = groups.get(groupKey(record.params[settings.groupBy]))
    const lane = group ?? unassigned
    lane.push(record)
  }

  function label(column: KanbanColumn) {
    if (column.label?.includes(':')) return t(column.label)
    return (
      column.label ??
      property?.availableValues?.find(({ value }) => value === String(column.value))?.label ??
      String(column.value)
    )
  }

  function canMove(record: RecordJSON, column: KanbanColumn) {
    return (
      writable &&
      isRecordActionAllowed('edit', resource, record) &&
      groupKey(record.params[settings.groupBy]) !== String(column.value) &&
      evaluateShowWhen(property?.showWhen, { ...record.params, [settings.groupBy]: column.value })
    )
  }

  async function move(record: RecordJSON, column: KanbanColumn) {
    if (moving || !canMove(record, column)) return
    setMoving(true)
    try {
      if (!edit || !(await confirmGuard(edit, dialogs))) return
      const result = await update.mutateAsync({
        id: record.id,
        payload: { [settings.groupBy]: column.value },
        expectedVersion: record.version,
      })
      if (result.record.baseError || Object.keys(result.record.errors).length > 0) {
        notify.error({ key: 'recordViews:moveFailed' })
      }
    } catch {
      notify.error({ key: 'recordViews:moveFailed' })
    } finally {
      setMoving(false)
    }
  }

  const dragged = result.records.find(({ id }) => id === draggedId)
  const lanes = columns.map((column) => ({
    column,
    records: groups.get(String(column.value)) ?? [],
  }))
  const allLanes: Array<{ column?: KanbanColumn; records: RecordJSON[] }> = unassigned.length
    ? [...lanes, { records: unassigned }]
    : lanes

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div
        className="grid min-w-0 items-start gap-3 overflow-x-auto rounded-lg px-0.5 pb-2 pt-0.5 focus-visible:outline-ring sm:gap-4"
        style={{ gridTemplateColumns: `repeat(${allLanes.length}, minmax(min(15rem, 76vw), 1fr))` }}
        role="region"
        aria-label={t('recordViews:kanban')}
        tabIndex={0}
      >
        {allLanes.map(({ column, records }, index) => {
          const key = column ? String(column.value) : undefined
          const validDrop = Boolean(dragged && column && canMove(dragged, column))
          const title = column ? label(column) : t('recordViews:other')
          return (
            <Card
              key={column ? `lane-${key}` : 'other'}
              className={cn(
                'min-h-40 min-w-0 bg-muted/35 shadow-none transition-colors',
                validDrop &&
                  hovered === key &&
                  'border-primary/60 bg-accent inset-ring-1 inset-ring-primary/40',
              )}
              onDragOver={(event) => {
                if (!validDrop) return
                event.preventDefault()
                event.dataTransfer.dropEffect = 'move'
                setHovered(key)
              }}
              onDragLeave={(event) => {
                if (
                  !(event.relatedTarget instanceof Node) ||
                  !event.currentTarget.contains(event.relatedTarget)
                )
                  setHovered(undefined)
              }}
              onDrop={(event) => {
                event.preventDefault()
                setDraggedId(undefined)
                setHovered(undefined)
                if (dragged && column && validDrop) void move(dragged, column)
              }}
            >
              <CardHeader className="flex-row items-center justify-between gap-2 px-3 py-3 sm:p-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className={cn(
                      'size-2 shrink-0 rounded-full',
                      column ? laneTones[index % laneTones.length] : 'bg-muted-foreground',
                    )}
                    aria-hidden="true"
                  />
                  <CardTitle className="truncate text-sm capitalize" title={title}>
                    {title}
                  </CardTitle>
                </div>
                {!result.pending && (
                  <Badge variant="secondary" className="rounded-full tabular-nums">
                    {records.length}
                  </Badge>
                )}
              </CardHeader>
              <CardContent className="px-2.5 pb-2.5 sm:px-2.5 sm:pb-2.5">
                <ul className="flex flex-col gap-2" aria-label={title}>
                  {records.map((record) => {
                    const title =
                      cardText(record, settings.cardTitle) ?? (record.title || record.id)
                    const subtitle = cardText(record, settings.cardSubtitle)
                    const initials = title
                      .split(/\s+/)
                      .slice(0, 2)
                      .map((part) => Array.from(part)[0])
                      .join('')
                    const destinations = columns.filter((destination) =>
                      canMove(record, destination),
                    )
                    return (
                      <li
                        key={record.id}
                        draggable={destinations.length > 0 && !moving}
                        onDragStart={(event) => {
                          if (!destinations.length || moving) {
                            event.preventDefault()
                            return
                          }
                          event.dataTransfer.setData('text/plain', record.id)
                          event.dataTransfer.effectAllowed = 'move'
                          setDraggedId(record.id)
                        }}
                        onDragEnd={() => {
                          setDraggedId(undefined)
                          setHovered(undefined)
                        }}
                        className={cn(
                          'flex min-w-0 items-center gap-2.5 rounded-lg border border-border bg-card px-2.5 py-2.5 text-sm shadow-xs transition-colors hover:border-muted-foreground/50',
                          record.id === draggedId && 'opacity-50',
                          destinations.length > 0 && 'cursor-grab',
                        )}
                      >
                        {subtitle && subtitle !== title && (
                          <Avatar className="size-8 shrink-0" aria-hidden="true">
                            <AvatarFallback className="bg-muted text-[11px] font-semibold uppercase text-muted-foreground">
                              {initials}
                            </AvatarFallback>
                          </Avatar>
                        )}
                        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                          <ViewRecordTitle
                            resource={resource}
                            record={record}
                            title={title}
                            className="truncate text-sm"
                          />
                          {subtitle && subtitle !== title && (
                            <span
                              className="truncate text-xs text-muted-foreground"
                              title={subtitle}
                            >
                              {subtitle}
                            </span>
                          )}
                        </div>
                        {destinations.length > 0 && (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="size-7 shrink-0 text-muted-foreground"
                                disabled={moving}
                                aria-label={t('recordViews:moveCard', {
                                  record: title,
                                })}
                              >
                                <Ellipsis />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuLabel>
                                {t('recordViews:moveCard', { record: title })}
                              </DropdownMenuLabel>
                              <DropdownMenuGroup>
                                {destinations.map((destination) => (
                                  <DropdownMenuItem
                                    key={String(destination.value)}
                                    onSelect={() => void move(record, destination)}
                                  >
                                    <ArrowRight data-icon="inline-start" />
                                    {label(destination)}
                                  </DropdownMenuItem>
                                ))}
                              </DropdownMenuGroup>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        )}
                      </li>
                    )
                  })}
                  {!records.length && !result.pending && (
                    <li className="rounded-md border border-dashed border-border px-3 py-5 text-center text-xs text-muted-foreground">
                      {t('recordViews:noCards')}
                    </li>
                  )}
                </ul>
              </CardContent>
            </Card>
          )
        })}
      </div>
      <ViewRecordsFeedback result={result} />
    </div>
  )
}
