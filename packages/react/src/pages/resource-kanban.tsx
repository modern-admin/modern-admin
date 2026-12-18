import * as React from 'react'
import {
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
  DropdownMenuTrigger,
} from '@modern-admin/ui'
import { Ellipsis } from 'lucide-react'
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
        className="flex min-w-0 gap-3 overflow-x-auto pb-2"
        role="region"
        aria-label={t('recordViews:kanban')}
        tabIndex={0}
      >
        {allLanes.map(({ column, records }) => {
          const key = column ? String(column.value) : undefined
          const validDrop = Boolean(dragged && column && canMove(dragged, column))
          const title = column ? label(column) : t('recordViews:other')
          return (
            <Card
              key={column ? `lane-${key}` : 'other'}
              className={cn(
                'w-64 shrink-0 gap-3 pb-3 pt-3 sm:w-72',
                validDrop && hovered === key && 'ring-2 ring-ring',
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
              <CardHeader className="flex flex-row items-center justify-between gap-2 px-3">
                <CardTitle>{title}</CardTitle>
                <Badge variant="secondary">{records.length}</Badge>
              </CardHeader>
              <CardContent className="px-3">
                <ul className="flex flex-col gap-2" aria-label={title}>
                  {records.map((record) => {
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
                          'flex min-w-0 items-start justify-between gap-2 rounded-md border border-border p-2 text-sm',
                          destinations.length > 0 && 'cursor-grab',
                        )}
                      >
                        <ViewRecordTitle resource={resource} record={record} />
                        {destinations.length > 0 && (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                disabled={moving}
                                aria-label={t('recordViews:moveCard', {
                                  record: record.title || record.id,
                                })}
                              >
                                <Ellipsis />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuGroup>
                                {destinations.map((destination) => (
                                  <DropdownMenuItem
                                    key={String(destination.value)}
                                    onSelect={() => void move(record, destination)}
                                  >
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
                    <li className="text-sm text-muted-foreground">{t('recordViews:noCards')}</li>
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
