// List page powered by @tanstack/react-table. Server-side sorting / filtering
// / pagination — TanStack just handles state + UI. Each visible PropertyJSON
// becomes a column; reference cells link to the related record's show page,
// id cells link to their own show page, and clicking anywhere else in a row
// opens edit. A toolbar offers global search, per-column filters and column
// visibility, plus a paginator with page-size selector.

import * as React from 'react'
import { useQueryClient } from '@tanstack/react-query'
import {
  stableCacheStringify,
  type FilterCriterion,
  type FilterInput,
  type FilterMap,
} from '@modern-admin/core'
import {
  columnFilteringFeature,
  columnResizingFeature,
  columnSizingFeature,
  type ColumnVisibilityState,
  type ColumnDef,
  type ColumnFiltersState,
  type ColumnSizingState,
  flexRender,
  type ReactTable,
  rowPaginationFeature,
  rowSelectionFeature,
  rowSortingFeature,
  type RowSelectionState,
  type SortingState,
  tableFeatures,
  useTable,
  columnVisibilityFeature,
} from '@tanstack/react-table'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Checkbox,
  cn,
  DatePicker,
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  Input,
  Kbd,
  Label,
  Popover,
  PopoverContent,
  PopoverTrigger,
  ScrollArea,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  Skeleton,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  ToggleGroup,
  ToggleGroupItem,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  dateFnsLocale,
  Pagination,
} from '@modern-admin/ui'
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CalendarDays,
  Columns3,
  Table2,
  Download,
  Eye,
  Inbox,
  ListFilter,
  MoreHorizontal,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Trash2,
  Upload,
  X,
  Zap,
} from 'lucide-react'
import {
  useBulkDeleteRecords,
  useDeleteRecord,
  useDistinctValues,
  useFeatures,
  useInvokeBulkAction,
  useInvokeRecordAction,
  useInvokeResourceAction,
  useRecords,
  useRefreshRecords,
  useResource,
} from '../hooks.js'
import { PropertyDisplay } from '../property-renderer.js'
import { ReferenceCombobox, ReferenceLink, ReferenceLinkList } from '../reference.js'
import {
  Link,
  type ListQueryState,
  type Route,
  useNavigate,
  useOpenInNewTab,
  useRoute,
} from '../router.js'
import { useI18n } from '../i18n.js'
import { useNotify } from '../notify.js'
import { useDialogs } from '../dialogs.js'
import { useHotkey } from '../use-hotkey.js'
import { homeCrumb, PageBreadcrumbs } from '../breadcrumbs.js'
import { useAdminClient } from '../provider.js'
import { RecycleBinDialog } from '../components/recycle-bin-dialog.js'
import { ResourceCalendar } from './resource-calendar.js'
import { ResourceKanban } from './resource-kanban.js'
import { dateKey } from './resource-calendar-dates.js'
import { viewRecordsKey } from './resource-view-records.js'
import { BulkEditDialog } from './bulk-edit-dialog.js'
import { CsvImportDialog } from './csv-import-dialog.js'
import { ExportDialog } from './export-dialog.js'
import {
  ALL_DATE_OPS,
  ALL_NUMERIC_OPS,
  ALL_REFERENCE_OPS,
  ALL_STRING_OPS,
  type DateFilterOp,
  DATE_NULLARY,
  encodeDateFilter,
  encodeFilter,
  encodeInFilterValues,
  encodeNumericFilter,
  encodeReferenceFilter,
  type NumericFilterOp,
  NUMERIC_NULLARY,
  NULLARY_OPS,
  ONE_OF_DEFAULT_MAX,
  parseDateFilter,
  parseFilterString,
  parseNumericFilter,
  parseReferenceFilter,
  type ReferenceFilterOp,
  REFERENCE_NULLARY,
  type StringFilterOp,
} from './filter-codecs.js'
import {
  ActionMenu,
  ActionMenuItems,
  isActionAllowedForResource,
  isRecordActionAllowed,
  visibleRecordActions,
} from '../action-menu.js'
import { visibleRecordProperties } from '../relations.js'
import type {
  ActionDescriptor,
  ListQuery,
  PropertyJSON,
  RecordJSON,
  ResourceJSON,
} from '../types.js'
import { confirmGuard } from '../action-guard.js'
import { showActionNotice } from '../action-notice.js'
import { hasActionComponent, useActionLauncher } from '../action-launcher.js'

import { ColumnOrderDialog, SavedViewsMenu, useSavedViews } from '../components/saved-views.js'

const LIST_TABLE_FEATURES = tableFeatures({
  columnFilteringFeature,
  rowSortingFeature,
  rowPaginationFeature,
  rowSelectionFeature,
  columnVisibilityFeature,
  columnSizingFeature,
  columnResizingFeature,
})

type ListTableFeatures = typeof LIST_TABLE_FEATURES
type ListColumnDef = ColumnDef<ListTableFeatures, RecordJSON>
type ListTable = ReactTable<ListTableFeatures, RecordJSON>

const PAGE_SIZES = [10, 20, 50, 100] as const

// Cycling widths for skeleton cells — varied so rows don't look identical.
const SKEL_WIDTHS = ['w-16', 'w-24', 'w-20', 'w-32', 'w-14', 'w-28', 'w-18', 'w-22'] as const

/** Attach click-and-drag horizontal scrolling to a scroll container.
 *
 *  Used on the table wrapper and the pagination buttons row so users on a
 *  mouse can drag horizontally without first scrolling to the native scroll-
 *  bar. Mouse-only — touch devices already get smooth native momentum
 *  scrolling. Engages only after a small movement threshold so plain clicks
 *  on rows/buttons still fire, and swallows the synthetic post-drag click to
 *  avoid accidental navigation. Returns a cleanup function. */
function attachDragScroll(el: HTMLElement): () => void {
  const DRAG_THRESHOLD = 5
  let startX = 0
  let startScrollLeft = 0
  let pointerId: number | null = null
  let dragging = false
  let armed = false

  const onPointerDown = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return
    const target = e.target as HTMLElement | null
    if (!target) return
    if (e.button !== 0) return
    if (
      target.closest(
        'button, a, input, label, [role="checkbox"], [role="menuitem"], [data-resize-handle], [contenteditable="true"]',
      )
    )
      return
    if (el.scrollWidth <= el.clientWidth) return
    armed = true
    dragging = false
    pointerId = e.pointerId
    startX = e.clientX
    startScrollLeft = el.scrollLeft
  }

  const onPointerMove = (e: PointerEvent) => {
    if (!armed || pointerId !== e.pointerId) return
    const dx = e.clientX - startX
    if (!dragging) {
      if (Math.abs(dx) < DRAG_THRESHOLD) return
      dragging = true
      el.setPointerCapture(pointerId)
      el.style.cursor = 'grabbing'
      el.style.userSelect = 'none'
    }
    el.scrollLeft = startScrollLeft - dx
    e.preventDefault()
  }

  const endDrag = (e: PointerEvent) => {
    if (pointerId !== e.pointerId) return
    armed = false
    if (dragging) {
      dragging = false
      if (el.hasPointerCapture(pointerId)) el.releasePointerCapture(pointerId)
      el.style.cursor = ''
      el.style.userSelect = ''
      const swallow = (ev: MouseEvent) => {
        ev.stopPropagation()
        ev.preventDefault()
      }
      el.addEventListener('click', swallow, { capture: true, once: true })
    }
    pointerId = null
  }

  el.addEventListener('pointerdown', onPointerDown)
  el.addEventListener('pointermove', onPointerMove)
  el.addEventListener('pointerup', endDrag)
  el.addEventListener('pointercancel', endDrag)
  return () => {
    el.removeEventListener('pointerdown', onPointerDown)
    el.removeEventListener('pointermove', onPointerMove)
    el.removeEventListener('pointerup', endDrag)
    el.removeEventListener('pointercancel', endDrag)
  }
}

/** Reasonable starting width per property type. Users can resize from there
 *  and the chosen widths are persisted per-resource in localStorage. */
function defaultColumnSize(property: PropertyJSON): number {
  if (property.isId) return 100
  switch (property.type) {
    case 'boolean':
      return 110
    case 'date':
      return 140
    case 'datetime':
      return 180
    case 'number':
    case 'float':
    case 'money':
    case 'currency':
      return 120
    case 'color':
      return 140
    case 'reference':
      return 200
    case 'richtext':
    case 'textarea':
      return 320
    default:
      return 200
  }
}

const COLUMN_SIZE_STORAGE_PREFIX = 'modern-admin:colSizes:'

// Internal system columns (_select, _actions) must never have their sizes
// persisted — their widths are determined by the layout logic, not the user.
const isSystemCol = (id: string) => id.startsWith('_')

function loadColumnSizing(resourceId: string): ColumnSizingState {
  if (typeof window === 'undefined') return {}
  try {
    const raw = window.localStorage.getItem(COLUMN_SIZE_STORAGE_PREFIX + resourceId)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as ColumnSizingState
    return Object.fromEntries(Object.entries(parsed).filter(([k]) => !isSystemCol(k)))
  } catch {
    return {}
  }
}

function saveColumnSizing(resourceId: string, sizing: ColumnSizingState): void {
  if (typeof window === 'undefined') return
  try {
    const toSave = Object.fromEntries(Object.entries(sizing).filter(([k]) => !isSystemCol(k)))
    window.localStorage.setItem(COLUMN_SIZE_STORAGE_PREFIX + resourceId, JSON.stringify(toSave))
  } catch {
    /* quota / private mode — ignore */
  }
}

/** Toggles for individual chrome / toolbar pieces. All default to `true`. */
export interface ResourceListFeatures {
  breadcrumbs?: boolean
  title?: boolean
  refresh?: boolean
  filters?: boolean
  columns?: boolean
  export?: boolean
  create?: boolean
  bulk?: boolean
  /** Toolbar-level "Actions" dropdown for resource-scoped custom actions. */
  actions?: boolean
  /** Per-column filter popovers in the table header. */
  headerFilters?: boolean
  /** Wrap table + toolbar in a Card. Set false when embedding inside another card. */
  card?: boolean
}

export interface ResourceListPageProps {
  resourceId: string
  /** When provided, the table runs in "controlled" mode: query state comes
   *  from props instead of the URL hash. Both `query` and `onQueryChange`
   *  must be supplied together. */
  query?: ListQueryState
  onQueryChange?: (next: ListQueryState) => void
  /** Filters always applied to the data query but hidden from the filter UI
   *  and never written to the URL. Used to embed the list as a related-records
   *  view filtered by a parent record's id. */
  lockedFilters?: FilterMap
  features?: ResourceListFeatures
  /** When provided, row selection is controlled from outside. The
   *  internal bulk action bar should be hidden (`features.bulk = false`)
   *  in this mode — the parent is consuming the selection. */
  selectedIds?: ReadonlyArray<string>
  onSelectionChange?: (next: string[]) => void
  /** Disable row click → edit and link cells. Used by the picker dialog
   *  so clicking a row just toggles selection. */
  disableRowNavigation?: boolean
  /** In embedded mode (`card: false`), whether the internal scroll container
   *  and paginator carry their own horizontal padding (`px-6`). Defaults to
   *  true — correct for the picker dialog whose body has no padding. Set to
   *  false when the host already pads the list (e.g. the related-records tabs
   *  embed inside a `CardContent`), otherwise the two paddings stack and the
   *  table no longer spans the block's full width. */
  embedPadding?: boolean
}

export function ResourceListPage({
  resourceId,
  query: controlledQuery,
  onQueryChange,
  lockedFilters,
  features,
  selectedIds: controlledSelectedIds,
  onSelectionChange,
  disableRowNavigation,
  embedPadding = true,
}: ResourceListPageProps): React.ReactElement {
  const resource = useResource(resourceId)
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const openInNewTab = useOpenInNewTab()
  const route = useRoute()
  const remove = useDeleteRecord(resourceId)
  const bulkRemove = useBulkDeleteRecords(resourceId)
  const invokeRecord = useInvokeRecordAction(resourceId)
  const invokeBulk = useInvokeBulkAction(resourceId)
  const invokeResource = useInvokeResourceAction(resourceId)
  const { t } = useI18n()
  const notify = useNotify()
  const dialogs = useDialogs()
  const openActionComponent = useActionLauncher(resourceId)

  const isSelectionControlled =
    controlledSelectedIds !== undefined && onSelectionChange !== undefined
  const [internalRowSelection, setInternalRowSelection] = React.useState<RowSelectionState>({})
  const controlledRowSelection = React.useMemo<RowSelectionState>(() => {
    if (!isSelectionControlled) return {}
    const next: RowSelectionState = {}
    for (const id of controlledSelectedIds!) next[id] = true
    return next
  }, [isSelectionControlled, controlledSelectedIds])
  const explicitRowSelection = isSelectionControlled ? controlledRowSelection : internalRowSelection
  const setExplicitRowSelection = React.useCallback(
    (updater: RowSelectionState | ((prev: RowSelectionState) => RowSelectionState)) => {
      if (isSelectionControlled) {
        const prev = controlledRowSelection
        const next =
          typeof updater === 'function'
            ? (updater as (p: RowSelectionState) => RowSelectionState)(prev)
            : updater
        onSelectionChange!(Object.keys(next).filter((id) => next[id]))
        return
      }
      setInternalRowSelection(updater)
    },
    [isSelectionControlled, controlledRowSelection, onSelectionChange],
  )

  const isControlled = controlledQuery !== undefined && onQueryChange !== undefined
  const standalone = !isControlled && route.name === 'list' && route.resourceId === resourceId
  const adminFeatures = useFeatures()
  const client = useAdminClient()
  const canBulkEdit = Boolean(
    standalone &&
    !isSelectionControlled &&
    (features?.bulk ?? true) &&
    client.bulkEdit &&
    adminFeatures.bulkEditResources?.includes(resourceId) &&
    resource?.actions.some((action) => action.name === 'edit'),
  )
  const [allMatches, setAllMatches] = React.useState<{ scope: string; excluded: Set<string> }>()
  const canImport = Boolean(
    standalone &&
    client.csvImportOptions &&
    client.csvImport &&
    adminFeatures.csvImportResources?.includes(resourceId) &&
    isActionAllowedForResource('new', resource),
  )
  const f = React.useMemo(
    () => ({
      breadcrumbs: features?.breadcrumbs ?? true,
      title: features?.title ?? true,
      refresh: features?.refresh ?? true,
      filters: features?.filters ?? true,
      columns: features?.columns ?? true,
      export: features?.export ?? true,
      create: (features?.create ?? true) && isActionAllowedForResource('new', resource),
      // Selection exists to feed bulk actions. When the principal is allowed
      // none of them, the checkboxes and the selection bar would only lead to
      // a 403, so the whole surface goes away with them.
      bulk:
        (features?.bulk ?? true) &&
        (canBulkEdit || (resource?.actions ?? []).some((a) => a.actionType === 'bulk')),
      bulkDelete: isActionAllowedForResource('bulkDelete', resource, 'bulk'),
      actions: features?.actions ?? true,
      headerFilters: features?.headerFilters ?? true,
      card: features?.card ?? true,
    }),
    [canBulkEdit, features, resource],
  )

  const viewId = standalone && route.name === 'list' ? route.viewId : undefined
  const savedViews = useSavedViews(resourceId, standalone, viewId)
  const selectedView = savedViews.data?.views.find((view) => view.id === viewId)
  const savedSettings = selectedView?.settings
  const viewLoading = Boolean(viewId && savedViews.supported && savedViews.isPending)
  const needSavedView = Boolean(viewId && (!savedSettings || viewLoading || savedViews.isError))
  const layoutKey = viewId ?? resourceId
  const [layout, setLayout] = React.useState<{
    key: string
    order?: string[]
    visibility?: ColumnVisibilityState
  }>()
  const localLayout = layout?.key === layoutKey ? layout : undefined
  const columnOrder = localLayout?.order ?? savedSettings?.columnOrder
  const selectView = (id?: string) => {
    setLayout(undefined)
    setInternalRowSelection({})
    setAllMatches(undefined)
    navigate({ name: 'list', resourceId, viewId: id })
  }

  // ── URL-driven (or prop-driven) query state ──
  // In standalone mode, filters/page/perPage/sortBy/direction live in the URL
  // hash (`?page=2&perPage=50&sortBy=name&direction=asc&filters[email]=ada`)
  // so they survive refresh, back, and link sharing. In embedded mode, the
  // parent component owns the same state shape and passes it via `query`.
  const urlQuery = React.useMemo<ListQueryState>(() => {
    if (isControlled) return controlledQuery ?? {}
    if (route.name !== 'list' || route.resourceId !== resourceId) return {}
    if (route.query) return route.query
    if (!savedSettings) return {}
    const { filters, perPage, sortBy, direction, presentation } = savedSettings
    return { filters, perPage, sortBy, direction, presentation }
  }, [isControlled, controlledQuery, route, resourceId, savedSettings])

  const kanban = standalone ? resource?.views?.kanban : undefined
  const calendar = standalone ? resource?.views?.calendar : undefined
  const presentation =
    urlQuery.presentation === 'kanban' && kanban
      ? 'kanban'
      : urlQuery.presentation === 'calendar' && calendar
        ? 'calendar'
        : 'table'
  const alternate = presentation !== 'table'

  const sorting = React.useMemo<SortingState>(
    () => (urlQuery.sortBy ? [{ id: urlQuery.sortBy, desc: urlQuery.direction === 'desc' }] : []),
    [urlQuery.sortBy, urlQuery.direction],
  )
  const columnFilters = React.useMemo<ColumnFiltersState>(
    () =>
      urlQuery.filters
        ? Object.entries(urlQuery.filters).map(([id, value]) => ({ id, value }))
        : [],
    [urlQuery.filters],
  )
  const pagination = React.useMemo(
    () => ({
      pageIndex: (urlQuery.page ?? 1) - 1,
      pageSize: urlQuery.perPage ?? 20,
    }),
    [urlQuery.page, urlQuery.perPage],
  )

  const columnVisibility = React.useMemo<ColumnVisibilityState>(
    () =>
      localLayout?.visibility ??
      Object.fromEntries((savedSettings?.hiddenColumns ?? []).map((path) => [path, false])),
    [localLayout?.visibility, savedSettings],
  )
  const setColumnVisibility = (
    updater: ColumnVisibilityState | ((state: ColumnVisibilityState) => ColumnVisibilityState),
  ) => {
    const visibility = typeof updater === 'function' ? updater(columnVisibility) : updater
    setLayout({ ...localLayout, key: layoutKey, visibility })
  }
  const [columnSizing, setColumnSizing] = React.useState<ColumnSizingState>(() =>
    loadColumnSizing(resourceId),
  )
  // Reload + persist coherently. When resourceId changes we reload first
  // (and skip saving the old state under the new key); on subsequent updates
  // we persist the user's resize choices.
  const lastResourceIdRef = React.useRef(resourceId)
  React.useEffect(() => {
    if (lastResourceIdRef.current !== resourceId) {
      lastResourceIdRef.current = resourceId
      setColumnSizing(loadColumnSizing(resourceId))
      return
    }
    saveColumnSizing(resourceId, columnSizing)
  }, [resourceId, columnSizing])

  // Track the wrapper width so the last visible column can flex to fill any
  // leftover space (mirrors unitify's "distribute remaining space" pattern
  // without re-layouting all columns on every observe).
  const [wrapperWidth, setWrapperWidth] = React.useState(0)
  const roRef = React.useRef<ResizeObserver | null>(null)
  const dragCleanupRef = React.useRef<(() => void) | null>(null)
  const lastWidthRef = React.useRef(0)

  // The width feeds every column's rendered pixel size, so a naive
  // `setWrapperWidth` per observation re-renders the whole table. Anything
  // that animates the wrapper's width — notably the sidebar's 200ms
  // collapse/expand transition — therefore fired a full table render on every
  // frame and blocked the main thread for ~150-240ms, visibly stalling the
  // animation. Two guards: drop sub-pixel/no-op observations, and schedule the
  // update as a non-urgent transition so React can abandon the intermediate
  // renders and only commit the settled width.
  const commitWrapperWidth = React.useCallback((raw: number) => {
    const w = Math.round(raw)
    if (w === lastWidthRef.current) return
    lastWidthRef.current = w
    React.startTransition(() => setWrapperWidth(w))
  }, [])
  // Callback ref: re-attaches ResizeObserver and click-and-drag handlers
  // whenever the wrapper mounts. (Plain useRef + useEffect runs only once,
  // so if the wrapper is initially unmounted due to conditional rendering,
  // the observer never attaches.)
  const tableWrapperRef = React.useCallback(
    (el: HTMLDivElement | null) => {
      if (roRef.current) {
        roRef.current.disconnect()
        roRef.current = null
      }
      if (dragCleanupRef.current) {
        dragCleanupRef.current()
        dragCleanupRef.current = null
      }
      if (!el) return
      const ro = new ResizeObserver((entries) => {
        commitWrapperWidth(entries[0]?.contentRect.width ?? 0)
      })
      ro.observe(el)
      roRef.current = ro
      commitWrapperWidth(el.clientWidth)
      dragCleanupRef.current = attachDragScroll(el)
    },
    [commitWrapperWidth],
  )

  const updateUrlQuery = React.useCallback(
    (changes: Partial<ListQueryState>) => {
      const merged: ListQueryState = { ...urlQuery, ...changes }
      const next: ListQueryState = {}
      if (merged.page && merged.page > 1) next.page = merged.page
      if (merged.perPage && merged.perPage !== 20) next.perPage = merged.perPage
      if (merged.sortBy) next.sortBy = merged.sortBy
      if (merged.direction) next.direction = merged.direction
      if (merged.presentation) next.presentation = merged.presentation
      if (merged.month) next.month = merged.month
      if (merged.filters && Object.keys(merged.filters).length > 0) next.filters = merged.filters
      if (isControlled) {
        onQueryChange!(next)
        return
      }
      navigate({
        name: 'list',
        resourceId,
        ...(viewId ? { viewId, query: next } : Object.keys(next).length > 0 ? { query: next } : {}),
      })
    },
    [isControlled, onQueryChange, navigate, resourceId, urlQuery, viewId],
  )

  const handleSortingChange = React.useCallback(
    (updater: SortingState | ((prev: SortingState) => SortingState)) => {
      const next = typeof updater === 'function' ? updater(sorting) : updater
      const first = next[0]
      updateUrlQuery({
        sortBy: first?.id,
        direction: first ? (first.desc ? 'desc' : 'asc') : undefined,
        page: 1,
      })
    },
    [sorting, updateUrlQuery],
  )

  const handleFilterChange = React.useCallback(
    (updater: ColumnFiltersState | ((prev: ColumnFiltersState) => ColumnFiltersState)) => {
      const next = typeof updater === 'function' ? updater(columnFilters) : updater
      const filters: FilterMap = {}
      for (const f of next) {
        if (f.value != null && f.value !== '') filters[f.id] = f.value as FilterInput
      }
      updateUrlQuery({
        filters: Object.keys(filters).length > 0 ? filters : undefined,
        page: 1,
      })
    },
    [columnFilters, updateUrlQuery],
  )

  // Ref so column header popovers can read latest filter state without being
  // in the `columns` useMemo dependency array (which would recreate all columns
  // on every filter change).
  const columnFiltersRef = React.useRef(columnFilters)
  React.useEffect(() => {
    columnFiltersRef.current = columnFilters
  }, [columnFilters])

  const handleColumnFilterApply = React.useCallback(
    (updates: Record<string, FilterInput | null>) => {
      const next = columnFiltersRef.current.filter((f) => !(f.id in updates))
      for (const [id, value] of Object.entries(updates)) {
        if (value != null && value !== '') next.push({ id, value })
      }
      handleFilterChange(next)
    },
    [handleFilterChange],
  )

  const handlePaginationChange = React.useCallback(
    (
      updater:
        | { pageIndex: number; pageSize: number }
        | ((prev: { pageIndex: number; pageSize: number }) => {
            pageIndex: number
            pageSize: number
          }),
    ) => {
      const next = typeof updater === 'function' ? updater(pagination) : updater
      updateUrlQuery({
        page: next.pageIndex + 1,
        perPage: next.pageSize,
      })
    },
    [pagination, updateUrlQuery],
  )

  const query = React.useMemo<ListQuery>(() => {
    // Locked filters must win over URL or controlled filters, including exports.
    const mergedFilters = { ...(urlQuery.filters ?? {}), ...(lockedFilters ?? {}) }
    return {
      page: urlQuery.page ?? 1,
      perPage: urlQuery.perPage ?? 20,
      ...(urlQuery.sortBy
        ? {
            sortBy: urlQuery.sortBy,
            ...(urlQuery.direction ? { direction: urlQuery.direction } : {}),
          }
        : {}),
      ...(Object.keys(mergedFilters).length > 0 ? { filters: mergedFilters } : {}),
    }
  }, [
    urlQuery.page,
    urlQuery.perPage,
    urlQuery.sortBy,
    urlQuery.direction,
    urlQuery.filters,
    lockedFilters,
  ])

  const records = useRecords(resourceId, query, {
    enabled: !needSavedView && !alternate,
    keepPrevious: !viewId,
  })
  const matchScope = stableCacheStringify([resourceId, viewId, query.filters])
  const excluded = canBulkEdit && allMatches?.scope === matchScope ? allMatches.excluded : undefined
  const pageRecords = records.data?.records
  const rowSelection = React.useMemo<RowSelectionState>(() => {
    if (!excluded) return explicitRowSelection
    return Object.fromEntries(
      (pageRecords ?? []).filter((row) => !excluded.has(row.id)).map((row) => [row.id, true]),
    )
  }, [excluded, explicitRowSelection, pageRecords])
  const setRowSelection = React.useCallback(
    (updater: RowSelectionState | ((prev: RowSelectionState) => RowSelectionState)) => {
      if (!excluded) {
        setExplicitRowSelection(updater)
        return
      }
      const next = typeof updater === 'function' ? updater(rowSelection) : updater
      const nextExcluded = new Set(excluded)
      for (const row of pageRecords ?? []) {
        if (next[row.id]) nextExcluded.delete(row.id)
        else nextExcluded.add(row.id)
      }
      setAllMatches({ scope: matchScope, excluded: nextExcluded })
    },
    [excluded, matchScope, pageRecords, rowSelection, setExplicitRowSelection],
  )
  const clearSelection = () => {
    setAllMatches(undefined)
    setExplicitRowSelection({})
  }

  // Refresh means "show me what the database holds now" — the request
  // carries `Cache-Control: no-cache` so the server reads past its own
  // caches and busts them when the rows turn out to have changed.
  const refreshTable = useRefreshRecords(resourceId, query)
  const refreshRecords = () =>
    alternate
      ? queryClient.invalidateQueries({ queryKey: viewRecordsKey(resourceId) })
      : refreshTable()

  const visible = React.useMemo<PropertyJSON[]>(() => {
    const all = resource
      ? visibleRecordProperties(resource.properties, 'list', resource.propertyOrder?.list)
      : []
    const visible = lockedFilters ? all.filter((p) => !(p.path in lockedFilters)) : all
    if (!columnOrder?.length) return visible
    const positions = new Map(columnOrder.map((path, index) => [path, index]))
    return visible.sort(
      (left, right) =>
        (positions.get(left.path) ?? visible.length) -
        (positions.get(right.path) ?? visible.length),
    )
  }, [resource, lockedFilters, columnOrder])

  // The filter panel has its own view — `filterProperties` (whitelist + order)
  // or, absent that, every property whose `isVisible.filter` holds. Feeding it
  // `visible` would tie filtering to the table columns, so a property hidden
  // from the list becomes unfilterable and one hidden from filters still shows
  // up. Both sets are computed server-side; use the matching one.
  const filterable = React.useMemo<PropertyJSON[]>(() => {
    const all = resource
      ? visibleRecordProperties(resource.properties, 'filter', resource.propertyOrder?.filter)
      : []
    // Locked filters are fixed for the whole view — offering them as editable
    // filter inputs would let the user contradict the lock.
    if (lockedFilters && Object.keys(lockedFilters).length > 0) {
      return all.filter((p) => !(p.path in lockedFilters))
    }
    return all
  }, [resource, lockedFilters])

  // Header (per-column) filters answer the same question as the panel, so they
  // follow the same view: a column that isn't filterable gets no filter icon.
  const filterablePaths = React.useMemo(() => new Set(filterable.map((p) => p.path)), [filterable])

  const canOpenTrash =
    standalone && f.actions && resource?.recycleBin && isActionAllowedForResource('trash', resource)
  const { customResourceActions, customRecordActions, customBulkActions } = React.useMemo(() => {
    const builtInActionNames = new Set([
      'list',
      'show',
      'new',
      'edit',
      'delete',
      'bulkDelete',
      'search',
      'values',
      ...(resource?.recycleBin ? ['trash', 'restore'] : []),
    ])
    const actions = resource?.actions ?? []
    return {
      customResourceActions: actions.filter(
        (a) => a.actionType === 'resource' && !builtInActionNames.has(a.name),
      ),
      customRecordActions: actions.filter(
        (a) => a.actionType === 'record' && !builtInActionNames.has(a.name),
      ),
      customBulkActions: actions.filter(
        (a) => a.actionType === 'bulk' && !builtInActionNames.has(a.name),
      ),
    }
  }, [resource])

  // Delete + custom-action handlers are identical for the desktop table rows
  // and the mobile record cards, so both surfaces share these factories rather
  // than each carrying its own copy of the confirm-dialog / mutate plumbing.
  const makeDeleteHandler = React.useCallback(
    (record: RecordJSON) => async () => {
      const ok = await dialogs.confirm({
        title: t('common:confirmDelete'),
        description: record.title || record.id,
        confirmLabel: t('common:delete'),
        destructive: true,
      })
      if (!ok) return
      remove.mutate(record.id, {
        onSuccess: () => notify.success({ key: 'toast:deleted' }),
        onError: (err) =>
          notify.error(
            { key: 'toast:deleteFailed' },
            { description: err instanceof Error ? err.message : String(err) },
          ),
      })
    },
    [dialogs, t, remove, notify],
  )

  const makeInvokeRecordHandler = React.useCallback(
    (record: RecordJSON) => async (action: ActionDescriptor) => {
      // Actions with their own UI collect a payload first; the guard runs
      // inside that flow (or not at all — the component is the confirmation).
      if (hasActionComponent(action)) {
        openActionComponent(action, { recordId: record.id })
        return
      }
      if (!(await confirmGuard(action, dialogs))) return
      invokeRecord.mutate(
        { recordId: record.id, actionName: action.name },
        {
          onSuccess: (res) => showActionNotice(notify, res.notice),
          onError: (err) => notify.error({ message: err.message }),
        },
      )
    },
    [dialogs, invokeRecord, notify, openActionComponent],
  )

  // Where a click on the row body goes. Edit is the default landing spot, but
  // a principal who may only read the record has to land on the show page
  // instead of a form that 403s on save — and one allowed neither gets an
  // inert row rather than a dead end.
  const rowTarget = React.useCallback(
    (record: RecordJSON): Route | null => {
      if (isRecordActionAllowed('edit', resource, record)) {
        return { name: 'edit', resourceId, recordId: record.id }
      }
      if (isRecordActionAllowed('show', resource, record)) {
        return { name: 'show', resourceId, recordId: record.id }
      }
      return null
    },
    [resource, resourceId],
  )

  const showSelectColumn = f.bulk || isSelectionControlled
  const columns = React.useMemo<ListColumnDef[]>(() => {
    const cols: ListColumnDef[] = []
    if (showSelectColumn) {
      cols.push({
        id: '_select',
        enableSorting: false,
        enableHiding: false,
        enableResizing: false,
        size: 40,
        minSize: 0,
        header: ({ table }) => {
          const all = table.getIsAllPageRowsSelected()
          const some = table.getIsSomePageRowsSelected()
          return (
            <Checkbox
              checked={all ? true : some ? 'indeterminate' : false}
              onCheckedChange={(v) => table.toggleAllPageRowsSelected(!!v)}
              aria-label={t('common:selectAll')}
            />
          )
        },
        cell: ({ row }) => (
          <Checkbox
            checked={row.getIsSelected()}
            onCheckedChange={(v) => row.toggleSelected(!!v)}
            onClick={(e) => e.stopPropagation()}
            aria-label={t('common:selectRow')}
          />
        ),
      })
    }
    cols.push(
      ...visible.map<ListColumnDef>((property) => ({
        id: property.path,
        accessorFn: (row) => row.params[property.path],
        size: defaultColumnSize(property),
        minSize: 80,
        header: ({ column }) => (
          <div className="flex items-center gap-0.5">
            <SortHeader
              property={property}
              state={
                column.getIsSorted() === 'asc'
                  ? 'asc'
                  : column.getIsSorted() === 'desc'
                    ? 'desc'
                    : 'none'
              }
              onSort={() => {
                if (!property.isSortable) return
                const cur = column.getIsSorted()
                if (cur === false) column.toggleSorting(false)
                else if (cur === 'asc') column.toggleSorting(true)
                else column.clearSorting()
              }}
            />
            {f.headerFilters && filterablePaths.has(property.path) && (
              <ColumnFilterPopover
                property={property}
                getFilters={() => columnFiltersRef.current}
                onApply={handleColumnFilterApply}
                resourceId={resourceId}
                t={t}
              />
            )}
          </div>
        ),
        enableSorting: property.isSortable,
        cell: ({ row }) => (
          <CellContent
            resourceId={resourceId}
            recordId={row.original.id}
            property={property}
            value={row.original.params[property.path]}
            populated={row.original.populated}
            canShow={isRecordActionAllowed('show', resource, row.original)}
          />
        ),
      })),
    )
    if (!disableRowNavigation)
      cols.push({
        id: '_actions',
        header: () => null,
        enableSorting: false,
        enableHiding: false,
        enableResizing: false,
        size: 44,
        minSize: 0,
        cell: ({ row }) => (
          <RowActions
            t={t}
            record={row.original}
            resource={resource}
            customActions={customRecordActions}
            onView={() => navigate({ name: 'show', resourceId, recordId: row.original.id })}
            onEdit={() => navigate({ name: 'edit', resourceId, recordId: row.original.id })}
            onDelete={makeDeleteHandler(row.original)}
            onInvokeAction={makeInvokeRecordHandler(row.original)}
          />
        ),
      })
    return cols
  }, [
    visible,
    resource,
    resourceId,
    navigate,
    t,
    handleColumnFilterApply,
    filterablePaths,
    f.headerFilters,
    showSelectColumn,
    disableRowNavigation,
    customRecordActions,
    makeDeleteHandler,
    makeInvokeRecordHandler,
  ])

  const total = records.data?.meta.total ?? 0
  const pageCount = Math.max(1, Math.ceil(total / pagination.pageSize))

  const table = useTable({
    features: LIST_TABLE_FEATURES,
    data: records.data?.records ?? [],
    columns,
    pageCount,
    state: { sorting, columnFilters, columnVisibility, pagination, rowSelection, columnSizing },
    onSortingChange: handleSortingChange,
    onColumnFiltersChange: handleFilterChange,
    onColumnVisibilityChange: setColumnVisibility,
    onColumnSizingChange: setColumnSizing,
    onPaginationChange: handlePaginationChange,
    onRowSelectionChange: setRowSelection,
    enableRowSelection: true,
    manualSorting: true,
    manualFiltering: true,
    manualPagination: true,
    enableColumnResizing: true,
    // 'onEnd' commits the new size only when the user releases the handle,
    // avoiding a re-render storm that 'onChange' triggers on every mousemove.
    columnResizeMode: 'onEnd',
    defaultColumn: { minSize: 80, size: 200, maxSize: 800 },
    getRowId: (row) => row.id,
  })

  // Selection lives at the page level (we always know the IDs from rowSelection
  // keys because getRowId returns row.id). The bulk-delete button shows
  // whenever the user has at least one row selected.
  const selectedIds = React.useMemo(
    () => Object.keys(explicitRowSelection).filter((id) => explicitRowSelection[id]),
    [explicitRowSelection],
  )
  const selectedCount = selectedIds.length
  // An empty result set has two flavours. When there are NO active filters the
  // resource is genuinely empty, so we replace the table controls with a
  // "create your first record" empty state while retaining controls that act on
  // the resource itself (refresh and custom resource actions). When filters ARE
  // active the resource may well hold records — the current filters just match
  // none — so we must KEEP the toolbar (and its filter button) reachable,
  // otherwise the user is stranded with no way to relax the filters. This bites
  // the related-records embed, where a filter that matches nothing would
  // otherwise hide the filter button.
  const isEmpty = !records.isPending && !records.isError && total === 0
  const hasActiveFilters = columnFilters.length > 0
  const showStandaloneEmptyState = isEmpty && !hasActiveFilters
  const showFilteredEmptyState = isEmpty && hasActiveFilters
  // Skeletons appear only on the true first load, where `placeholderData:
  // keepPreviousData` has nothing to hold. Page/sort/filter changes and
  // background invalidations keep the prior rows on screen (isFetching, not
  // isPending) so the table never blanks out from under the user.
  const showSkeletons = records.isPending

  // ── Keyboard shortcuts ──
  // Plain `n` creates, `r` refreshes, `f` opens the filters drawer.
  // Bare-key bindings are skipped while typing in inputs. Ctrl+N would
  // be the conventional choice for "new" but every major browser
  // reserves it for "new window" and won't surrender the keydown, so we
  // settle for a single-letter binding consistent with `r` / `f`.
  useHotkey(
    'n',
    () => {
      navigate({ name: 'new', resourceId })
    },
    { enabled: f.create, description: t('common:new') },
  )
  useHotkey(
    'r',
    () => {
      if (!records.isFetching) void refreshRecords()
    },
    { enabled: f.refresh, description: t('common:refresh') },
  )
  const handleBulkDelete = React.useCallback(async () => {
    const ok = await dialogs.confirm({
      title: t('common:bulkDeleteConfirm', { count: selectedCount }),
      confirmLabel: t('common:delete'),
      destructive: true,
    })
    if (!ok) return
    bulkRemove.mutate(selectedIds, {
      onSuccess: () => {
        setRowSelection({})
        notify.success({ key: 'toast:bulkDeleted', params: { count: selectedCount } })
      },
      onError: (err) =>
        notify.error(
          { key: 'toast:bulkDeleteFailed' },
          { description: err instanceof Error ? err.message : String(err) },
        ),
    })
  }, [bulkRemove, dialogs, notify, selectedCount, selectedIds, setRowSelection, t])

  if (!resource) {
    return (
      <Card>
        <CardContent className="p-6">
          <Skeleton className="h-6 w-1/3" />
        </CardContent>
      </Card>
    )
  }

  const savedViewsMenu = savedViews.supported && (
    <SavedViewsMenu
      key={resourceId}
      resourceId={resourceId}
      views={savedViews.data?.views ?? []}
      selected={selectedView}
      canShare={savedViews.data?.canShare ?? false}
      canSave={!needSavedView}
      isPending={savedViews.isPending}
      isError={savedViews.isError}
      retry={() => void savedViews.refetch()}
      select={selectView}
      readSettings={() => ({
        filters: urlQuery.filters,
        ...(presentation !== 'table' ? { presentation } : {}),
        sortBy: urlQuery.sortBy,
        direction: urlQuery.direction,
        perPage: Math.min(200, Math.trunc(pagination.pageSize)),
        columnOrder: visible.map((property) => property.path),
        hiddenColumns: visible
          .filter((property) => columnVisibility[property.path] === false)
          .map((property) => property.path),
      })}
    />
  )

  if (needSavedView) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{resource.name}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col items-start gap-3">
          {viewLoading ? (
            <p role="status">{t('common:loading')}</p>
          ) : (
            <>
              <p role="alert">{t('views:unavailable')}</p>
              <Button variant="outline" onClick={() => selectView()}>
                {t('views:default')}
              </Button>
              {savedViewsMenu}
            </>
          )}
        </CardContent>
      </Card>
    )
  }

  const showCustomResourceActions = f.actions && customResourceActions.length > 0
  const showListControls = alternate || !showStandaloneEmptyState
  const showExport =
    f.export && presentation !== 'calendar' && (showListControls || adminFeatures.backgroundExport)

  const hasResourceActions =
    canImport ||
    (canBulkEdit && !alternate) ||
    showExport ||
    showCustomResourceActions ||
    (showListControls && f.create)
  const showSort =
    presentation !== 'calendar' &&
    showListControls &&
    visible.some((property) => property.isSortable)
  const hasViewControls =
    Boolean(kanban || calendar || savedViewsMenu) ||
    canOpenTrash ||
    f.refresh ||
    showSort ||
    (showListControls && (f.filters || (!alternate && f.columns)))
  const hasTitleRow = f.title || hasResourceActions
  const hasHeader = hasTitleRow || hasViewControls

  // CardHeader/Content add their own padding. When `card: false` we're embedded
  // inside another container that already provides spacing, so use a bare div
  // wrapper to avoid compounding paddings.
  const HeaderEl = f.card ? CardHeader : 'div'
  const ContentEl = f.card ? CardContent : 'div'
  const headerCls = cn('flex min-w-0 flex-col gap-3', f.card ? 'sm:px-6 sm:py-4' : 'mb-3')

  const inner = (
    <>
      {/* The trigger + panel normally live together inside the list controls
          (see `FilterControl`), which keeps the open/close state out of this
          component so toggling doesn't re-render the whole list body. Those
          controls are suppressed in the standalone empty state, so mount a
          trigger-less instance here to keep the `F` hotkey working. */}
      {f.filters && !showListControls && (
        <FilterControl
          showTrigger={false}
          properties={filterable}
          filters={columnFilters}
          onChange={handleFilterChange}
          resourceId={resourceId}
          t={t}
        />
      )}
      {hasHeader && (
        <HeaderEl className={headerCls}>
          {hasTitleRow && (
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
              {f.title && (
                <CardTitle className="min-w-0 truncate text-xl">{resource.name}</CardTitle>
              )}
              <div className="ml-auto flex min-w-0 flex-wrap items-center gap-1.5">
                {canBulkEdit && !alternate && (
                  <Button
                    variant="outline"
                    size="sm"
                    aria-label={t('bulkEdit:title')}
                    onClick={() =>
                      dialogs.open({
                        className: 'w-[calc(100%-1rem)] max-w-2xl gap-3 rounded-xl p-4 sm:p-5',
                        render: ({ close }) => (
                          <BulkEditDialog
                            resource={resource}
                            filters={query.filters}
                            selection={
                              excluded || selectedIds.length === 0
                                ? { mode: 'all', excludeIds: [...(excluded ?? [])] }
                                : { mode: 'selected', ids: selectedIds }
                            }
                            onClose={() => close()}
                          />
                        ),
                      })
                    }
                  >
                    <Pencil data-icon="inline-start" />
                    <span className="hidden sm:inline">{t('bulkEdit:title')}</span>
                  </Button>
                )}
                {canImport && (
                  <Button
                    variant="outline"
                    size="sm"
                    aria-label={t('transfer:import')}
                    onClick={() =>
                      dialogs.open({
                        className: 'w-[calc(100%-1rem)] max-w-2xl gap-3 rounded-xl p-4 sm:p-5',
                        render: ({ close }) => (
                          <CsvImportDialog resource={resource} onClose={() => close()} />
                        ),
                      })
                    }
                  >
                    <Upload data-icon="inline-start" />
                    <span className="hidden sm:inline">{t('transfer:import')}</span>
                  </Button>
                )}
                {showExport && (
                  <Button
                    variant="outline"
                    size="sm"
                    aria-label={t('common:export')}
                    onClick={() =>
                      dialogs.open({
                        className: 'w-[calc(100%-1rem)] max-w-xl gap-3 rounded-xl p-4 sm:p-5',
                        render: ({ close }) => (
                          <ExportDialog
                            resourceId={resourceId}
                            resourceLabel={resource.name}
                            properties={visible.filter(
                              (property) => columnVisibility[property.path] !== false,
                            )}
                            background={adminFeatures.backgroundExport}
                            query={query}
                            onClose={() => close()}
                          />
                        ),
                      })
                    }
                  >
                    <Download className="size-4" />
                    <span className="hidden sm:inline">{t('common:export')}</span>
                  </Button>
                )}
                {showCustomResourceActions && (
                  <ActionMenu
                    actions={customResourceActions}
                    onAction={async (action) => {
                      if (hasActionComponent(action)) {
                        openActionComponent(action)
                        return
                      }
                      if (!(await confirmGuard(action, dialogs))) return
                      invokeResource.mutate(
                        { actionName: action.name },
                        {
                          onSuccess: (res) => showActionNotice(notify, res.notice),
                          onError: (err) => notify.error({ message: err.message }),
                        },
                      )
                    }}
                    t={t}
                    trigger={
                      <Button variant="outline" size="sm" disabled={invokeResource.isPending}>
                        <Zap className="size-4" />
                        <span className="hidden sm:inline">{t('common:actions')}</span>
                      </Button>
                    }
                  />
                )}
                {showListControls && f.create && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button size="sm" onClick={() => navigate({ name: 'new', resourceId })}>
                        <Plus className="size-4" />
                        <span>{t('common:new')}</span>
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent className="flex items-center gap-1.5">
                      <span>{t('common:new')}</span>
                      <Kbd>N</Kbd>
                    </TooltipContent>
                  </Tooltip>
                )}
              </div>
            </div>
          )}
          {hasViewControls && (
            <div
              className={cn(
                'flex min-w-0 flex-wrap items-center gap-1.5',
                hasTitleRow && 'border-t border-border pt-3',
              )}
            >
              {(kanban || calendar) && (
                <ToggleGroup
                  type="single"
                  size="sm"
                  value={presentation}
                  aria-label={t('recordViews:layout')}
                  className="shrink-0 flex-nowrap gap-0.5 rounded-lg border border-border bg-muted/45 p-0.5"
                  onValueChange={(value) => {
                    if (value !== 'table' && value !== 'kanban' && value !== 'calendar') return
                    clearSelection()
                    updateUrlQuery({ presentation: value, page: 1 })
                  }}
                >
                  {(
                    [
                      ['table', Table2],
                      ...(kanban ? [['kanban', Columns3] as const] : []),
                      ...(calendar ? [['calendar', CalendarDays] as const] : []),
                    ] as const
                  ).map(([value, Icon]) => (
                    <ToggleGroupItem
                      key={value}
                      value={value}
                      aria-label={t(`recordViews:${value}`)}
                      className="h-7 min-w-8 px-2 text-muted-foreground data-[state=on]:bg-background data-[state=on]:text-foreground data-[state=on]:shadow-sm"
                    >
                      <Icon />
                      <span className="hidden min-[420px]:inline">{t(`recordViews:${value}`)}</span>
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              )}
              {showListControls && f.filters && (
                <FilterControl
                  showTrigger
                  properties={filterable}
                  filters={columnFilters}
                  onChange={handleFilterChange}
                  resourceId={resourceId}
                  t={t}
                />
              )}
              {!alternate && showListControls && f.columns && (
                <ColumnVisibilityMenu
                  table={table}
                  properties={visible}
                  onOrderChange={
                    standalone
                      ? (order) => setLayout({ ...localLayout, key: layoutKey, order })
                      : undefined
                  }
                  t={t}
                />
              )}
              {showSort && (
                <div
                  className={cn(
                    'flex min-w-0 items-center',
                    presentation === 'table' && 'sm:hidden',
                  )}
                >
                  <Select
                    value={
                      sorting[0] ? `${sorting[0].id}:${sorting[0].desc ? 'desc' : 'asc'}` : '_none_'
                    }
                    onValueChange={(v) => {
                      if (v === '_none_') {
                        handleSortingChange([])
                        return
                      }
                      const sep = v.lastIndexOf(':')
                      handleSortingChange([
                        { id: v.slice(0, sep), desc: v.slice(sep + 1) === 'desc' },
                      ])
                    }}
                  >
                    <SelectTrigger
                      className="h-8 w-auto min-w-0 max-w-48"
                      aria-label={t('common:sortBy')}
                    >
                      <ArrowUpDown className="size-3.5 shrink-0 text-muted-foreground" />
                      <SelectValue placeholder={t('common:sortBy')} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="_none_">{t('common:sortBy')}</SelectItem>
                      {visible
                        .filter((p) => p.isSortable)
                        .flatMap((p) => [
                          <SelectItem key={`${p.path}:asc`} value={`${p.path}:asc`}>
                            {p.label} ↑
                          </SelectItem>,
                          <SelectItem key={`${p.path}:desc`} value={`${p.path}:desc`}>
                            {p.label} ↓
                          </SelectItem>,
                        ])}
                    </SelectContent>
                  </Select>
                </div>
              )}
              <div className="ml-auto flex flex-wrap items-center gap-1.5">
                {savedViewsMenu}
                {canOpenTrash && (
                  <RecycleBinDialog key={'trash-' + resourceId} resource={resource} />
                )}
                {f.refresh && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => void refreshRecords()}
                        disabled={records.isFetching}
                        aria-label={t('common:refresh')}
                      >
                        <RefreshCw
                          className={records.isFetching ? 'size-4 animate-spin' : 'size-4'}
                        />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent className="flex items-center gap-1.5">
                      <span>{t('common:refresh')}</span>
                      <Kbd>R</Kbd>
                    </TooltipContent>
                  </Tooltip>
                )}
              </div>
            </div>
          )}
        </HeaderEl>
      )}
      <ContentEl className="flex min-w-0 flex-1 flex-col gap-2 sm:gap-3">
        {presentation === 'kanban' && kanban ? (
          <ResourceKanban resource={resource} settings={kanban} query={query} />
        ) : presentation === 'calendar' && calendar ? (
          <ResourceCalendar
            resource={resource}
            dateProperty={calendar.dateProperty}
            month={urlQuery.month ?? dateKey(new Date()).slice(0, 7)}
            onMonthChange={(month) => updateUrlQuery({ month })}
            query={{ filters: query.filters }}
          />
        ) : showStandaloneEmptyState ? (
          <Empty>
            <EmptyHeader>
              <EmptyMedia>
                <Inbox />
              </EmptyMedia>
              <EmptyTitle>{t('common:noRecords')}</EmptyTitle>
              {f.create && (
                <EmptyDescription>
                  {t('common:noRecordsHint', { resource: resource.name })}
                </EmptyDescription>
              )}
            </EmptyHeader>
            {f.create && (
              <EmptyContent>
                <Button size="sm" onClick={() => navigate({ name: 'new', resourceId })}>
                  <Plus className="size-4" />
                  {t('common:new')}
                </Button>
              </EmptyContent>
            )}
          </Empty>
        ) : showFilteredEmptyState ? (
          // Filters are active but match nothing. The toolbar (with its filter
          // button) stays visible above, so here we only offer a quick reset.
          <Empty>
            <EmptyHeader>
              <EmptyMedia>
                <ListFilter />
              </EmptyMedia>
              <EmptyTitle>{t('common:noMatchingRecords')}</EmptyTitle>
            </EmptyHeader>
            <EmptyContent>
              <Button variant="outline" size="sm" onClick={() => handleFilterChange([])}>
                <X className="size-4" />
                {t('common:clearFilters')}
              </Button>
            </EmptyContent>
          </Empty>
        ) : (
          <>
            {/* Bulk action bar — only visible when at least one row is selected.
                Sits above the list so the user can act on the selection without
                having to scroll. Mirrors a typical email-client multi-select. */}
            {f.bulk && (selectedCount > 0 || excluded) && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-primary/30 bg-primary/5 px-3 py-2">
                <div className="min-w-0 truncate text-sm font-medium">
                  {excluded
                    ? t('bulkEdit:selectedAll', { count: excluded.size })
                    : t('common:selectedCount', { count: selectedCount })}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={t('common:clearSelection')}
                    onClick={clearSelection}
                    disabled={bulkRemove.isPending}
                  >
                    <X className="size-4" />
                    <span className="hidden sm:inline">{t('common:clearSelection')}</span>
                  </Button>
                  {canBulkEdit && !excluded && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={records.isFetching}
                      onClick={() => {
                        setExplicitRowSelection({})
                        setAllMatches({ scope: matchScope, excluded: new Set() })
                      }}
                    >
                      {t('bulkEdit:selectAll')}
                    </Button>
                  )}
                  {!excluded && customBulkActions.length > 0 && (
                    <ActionMenu
                      actions={customBulkActions}
                      onAction={async (action) => {
                        if (hasActionComponent(action)) {
                          // The component collects the payload and runs the
                          // action itself; clearing the selection is deferred
                          // until it actually succeeds.
                          openActionComponent(action, {
                            recordIds: selectedIds,
                            onSuccess: () => setRowSelection({}),
                          })
                          return
                        }
                        if (!(await confirmGuard(action, dialogs))) return
                        invokeBulk.mutate(
                          { actionName: action.name, ids: selectedIds },
                          {
                            onSuccess: (res) => {
                              setRowSelection({})
                              showActionNotice(notify, res.notice)
                            },
                            onError: (err) => notify.error({ message: err.message }),
                          },
                        )
                      }}
                      t={t}
                      trigger={
                        <Button variant="outline" size="sm" disabled={invokeBulk.isPending}>
                          <Zap className="size-4" />
                          <span className="hidden sm:inline">{t('common:actions')}</span>
                        </Button>
                      }
                    />
                  )}
                  {!excluded && f.bulkDelete && (
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={handleBulkDelete}
                      disabled={bulkRemove.isPending}
                    >
                      <Trash2 className="size-4" />
                      <span className="hidden sm:inline">{t('common:deleteSelected')}</span>
                    </Button>
                  )}
                </div>
              </div>
            )}
            {/* Mobile: card-per-record stack. Hidden ≥ sm. */}
            <div className="space-y-2 sm:hidden">
              {showSkeletons &&
                Array.from({ length: pagination.pageSize }, (_, i) => (
                  <div
                    key={`skel-card-${i}`}
                    className="rounded-lg border border-border bg-card p-3"
                  >
                    <div className="flex items-start gap-3">
                      <Skeleton className="mt-1 h-4 w-4 flex-none rounded" />
                      <div className="flex-1 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex-1 space-y-1.5">
                            <Skeleton className="h-4 w-32" />
                            <Skeleton className="h-3 w-16" />
                          </div>
                          <Skeleton className="h-7 w-7 shrink-0 rounded" />
                        </div>
                        <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2">
                          {Array.from({ length: 4 }, (_, j) => (
                            <div key={j} className="space-y-1">
                              <Skeleton className="h-2.5 w-14" />
                              <Skeleton
                                className={`h-4 ${SKEL_WIDTHS[(i * 3 + j) % SKEL_WIDTHS.length]}`}
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              {!showSkeletons && records.isError && (
                <div className="rounded-md border border-border px-4 py-8 text-left text-destructive">
                  {t('common:loadFailed', { error: String(records.error) })}
                </div>
              )}
              {!showSkeletons &&
                table
                  .getRowModel()
                  .rows.map((row) => (
                    <RecordCard
                      key={row.id}
                      record={row.original}
                      properties={visible.filter(
                        (p) => table.getColumn(p.path)?.getIsVisible() ?? true,
                      )}
                      resourceId={resourceId}
                      resource={resource}
                      useVisibleTitle={visible.some((p) => columnVisibility[p.path] === false)}
                      showSelect={showSelectColumn}
                      openTarget={rowTarget(row.original)}
                      selected={row.getIsSelected()}
                      onToggleSelect={(v) => row.toggleSelected(v)}
                      onView={() =>
                        navigate({ name: 'show', resourceId, recordId: row.original.id })
                      }
                      onEdit={() =>
                        navigate({ name: 'edit', resourceId, recordId: row.original.id })
                      }
                      onDelete={makeDeleteHandler(row.original)}
                      customActions={customRecordActions}
                      onInvokeAction={makeInvokeRecordHandler(row.original)}
                      t={t}
                    />
                  ))}
            </div>

            {/* Desktop: tabular layout. Hidden < sm.
                `cursor-grab` is a hint that the table can be dragged
                horizontally; the actual drag handlers live in
                `tableWrapperRef`. The grip on column resize handles takes
                precedence (cursor-col-resize is set on a child) so users
                still get the right cursor while resizing. */}
            <div
              ref={tableWrapperRef}
              className="relative hidden cursor-grab overflow-x-auto rounded-md border border-border sm:block"
            >
              {(() => {
                // Distribute leftover wrapper space proportionally across data columns
                // so the table always fills the full wrapper width.
                // _select and _actions keep their fixed sizes; only data columns stretch.
                const leafCols = table.getVisibleLeafColumns()
                const totalSize = table.getCenterTotalSize()
                const wrapperW = wrapperWidth > 0 ? wrapperWidth : totalSize
                const extra = Math.max(0, wrapperW - totalSize)

                // _select (checkbox) and _actions stay fixed-width; only data
                // columns participate in proportional stretch.
                const fixedIds = new Set(['_select', '_actions'])
                const stretchCols = leafCols.filter((c) => !fixedIds.has(c.id))
                const stretchBaseTotal = stretchCols.reduce((s, c) => s + c.getSize(), 0)

                // Pre-compute each column's rendered pixel width (base + proportional boost).
                const renderedWidth = new Map<string, number>(
                  leafCols.map((c) => [c.id, c.getSize()]),
                )
                if (extra > 0 && stretchBaseTotal > 0) {
                  let assigned = 0
                  stretchCols.forEach((c, i) => {
                    const share =
                      i === stretchCols.length - 1
                        ? extra - assigned
                        : Math.floor((extra * c.getSize()) / stretchBaseTotal)
                    renderedWidth.set(c.id, c.getSize() + share)
                    assigned += share
                  })
                }

                const renderedTotal = totalSize + extra
                const sizeOf = (colId: string, base: number): number =>
                  renderedWidth.get(colId) ?? base

                // Resize guide: compute left offset using rendered (boosted) widths.
                const resizingHeader = table
                  .getHeaderGroups()
                  .flatMap((hg) => hg.headers)
                  .find((h) => h.column.getIsResizing())
                const deltaOffset = table.state.columnResizing.deltaOffset ?? 0
                const resizeLeft = resizingHeader
                  ? leafCols
                      .slice(0, leafCols.findIndex((c) => c.id === resizingHeader.column.id) + 1)
                      .reduce((s, c) => s + (renderedWidth.get(c.id) ?? c.getSize()), 0) +
                    deltaOffset
                  : 0

                return (
                  <div className="relative" style={{ width: renderedTotal }}>
                    {/* Use a raw <table> instead of the shadcn <Table> wrapper:
                        <Table> renders an internal <div className="overflow-auto">
                        which becomes the containing block for sticky cells, pinning
                        them to the off-screen right edge of the full table width
                        rather than the visible scroll area. */}
                    <table
                      className="w-full caption-bottom text-sm"
                      style={{ tableLayout: 'fixed', width: renderedTotal }}
                    >
                      <TableHeader>
                        {table.getHeaderGroups().map((hg) => (
                          <TableRow key={hg.id}>
                            {hg.headers.map((header) => (
                              <TableHead
                                key={header.id}
                                style={{ width: sizeOf(header.column.id, header.getSize()) }}
                                className={cn(
                                  'relative select-none',
                                  header.column.id === '_actions' &&
                                    'sticky right-0 z-20 bg-muted px-1 shadow-[-4px_0_8px_-6px_rgba(0,0,0,0.15)]',
                                )}
                              >
                                {header.isPlaceholder
                                  ? null
                                  : flexRender(header.column.columnDef.header, header.getContext())}
                                {header.column.getCanResize() && (
                                  <div
                                    data-resize-handle=""
                                    onMouseDown={header.getResizeHandler()}
                                    onTouchStart={header.getResizeHandler()}
                                    onClick={(e) => e.stopPropagation()}
                                    onDoubleClick={() => header.column.resetSize()}
                                    className={cn(
                                      'absolute right-0 top-0 z-10 h-full w-1.5 cursor-col-resize touch-none select-none bg-transparent hover:bg-primary/40',
                                      header.column.getIsResizing() && 'bg-primary',
                                    )}
                                    aria-hidden="true"
                                  />
                                )}
                              </TableHead>
                            ))}
                          </TableRow>
                        ))}
                      </TableHeader>
                      <TableBody>
                        {showSkeletons ? (
                          Array.from({ length: pagination.pageSize }, (_, i) => (
                            // `aria-busy` marks these as placeholders: one is
                            // rendered per page slot, so anything counting
                            // rows (assistive tech, tests) would otherwise
                            // read a full page of data that hasn't arrived.
                            <TableRow
                              key={`skel-${i}`}
                              aria-busy="true"
                              className="pointer-events-none"
                            >
                              {table.getVisibleLeafColumns().map((col, j) => (
                                <TableCell
                                  key={col.id}
                                  style={{ width: sizeOf(col.id, col.getSize()) }}
                                  className={cn(
                                    col.id === '_actions' &&
                                      'sticky right-0 z-10 bg-card px-1 shadow-[-4px_0_8px_-6px_rgba(0,0,0,0.15)]',
                                  )}
                                >
                                  {col.id === '_select' ? (
                                    <Skeleton className="h-4 w-4 rounded" />
                                  ) : col.id === '_actions' ? (
                                    <Skeleton className="h-8 w-8 rounded" />
                                  ) : (
                                    <Skeleton
                                      className={`h-4 ${SKEL_WIDTHS[(i * 3 + j) % SKEL_WIDTHS.length]}`}
                                    />
                                  )}
                                </TableCell>
                              ))}
                            </TableRow>
                          ))
                        ) : records.isError ? (
                          <TableRow>
                            <TableCell colSpan={columns.length} className="py-8">
                              <div className="sticky left-4 w-fit text-destructive">
                                {t('common:loadFailed', { error: String(records.error) })}
                              </div>
                            </TableCell>
                          </TableRow>
                        ) : (
                          table.getRowModel().rows.map((row) => (
                            <TableRow
                              key={row.id}
                              data-state={row.getIsSelected() && 'selected'}
                              className={cn(
                                'group',
                                (disableRowNavigation || rowTarget(row.original)) &&
                                  'cursor-pointer',
                              )}
                              onClick={(e) => {
                                const target = e.target as HTMLElement
                                if (
                                  target.closest('a, button, [role="menuitem"], [role="checkbox"]')
                                )
                                  return
                                if (disableRowNavigation) {
                                  row.toggleSelected(!row.getIsSelected())
                                  return
                                }
                                const to = rowTarget(row.original)
                                if (to) navigate(to)
                              }}
                              onAuxClick={(e) => {
                                if (e.button !== 1) return
                                const target = e.target as HTMLElement
                                if (target.closest('a, button, [role="menuitem"]')) return
                                if (disableRowNavigation) return
                                const to = rowTarget(row.original)
                                if (!to) return
                                e.preventDefault()
                                openInNewTab(to)
                              }}
                              onMouseDown={(e) => {
                                if (e.button === 1) {
                                  const target = e.target as HTMLElement
                                  if (target.closest('a, button, [role="menuitem"]')) return
                                  e.preventDefault()
                                }
                              }}
                            >
                              {row.getVisibleCells().map((cell) => (
                                <TableCell
                                  key={cell.id}
                                  style={{ width: sizeOf(cell.column.id, cell.column.getSize()) }}
                                  className={cn(
                                    'overflow-hidden',
                                    cell.column.id === '_actions' &&
                                      'sticky right-0 z-10 bg-card px-1 shadow-[-4px_0_8px_-6px_rgba(0,0,0,0.15)] group-hover:bg-muted group-data-[state=selected]:bg-muted',
                                  )}
                                >
                                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                                </TableCell>
                              ))}
                            </TableRow>
                          ))
                        )}
                      </TableBody>
                    </table>
                    {/* Vertical guide line follows the cursor while a column is being
                        resized. Position is computed from rendered (boosted) widths. */}
                    {resizingHeader && (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute top-0 z-20 h-full w-px bg-primary"
                        style={{ left: resizeLeft }}
                      />
                    )}
                  </div>
                )
              })()}
            </div>
          </>
        )}
      </ContentEl>
    </>
  )

  return (
    <div className={cn('flex flex-col', f.card ? 'min-h-full' : 'h-full')}>
      {f.breadcrumbs && (
        <PageBreadcrumbs
          className="mb-2 sm:mb-4"
          items={[homeCrumb(t('common:home')), { label: resource.name }]}
        />
      )}
      {f.card ? (
        <Card className="flex flex-1 flex-col">{inner}</Card>
      ) : (
        // Embedded mode (e.g. picker dialog): the table area scrolls
        // internally so the paginator below can sit flush at the host's
        // bottom edge, full-width, without a scrollbar gutter eating its
        // right side. `min-h-0` is required for `flex-1 overflow-y-auto`
        // inside a flex column to actually constrain its height. Horizontal
        // + top padding lives on the scroll container — the paginator is
        // a sibling so it stays edge-to-edge.
        <div
          className={cn(
            'flex min-h-0 flex-1 flex-col',
            // `embedPadding` doubles as the "self-contained scroll box" flag:
            // the picker dialog is a fixed-height host, so the table area
            // scrolls internally (`overflow-y-auto`) with its own padding.
            // The related-records embed flows in the page — no internal
            // vertical scroll, no padding — so the host scrollbar is the
            // only one and the vertical gutter here disappears.
            embedPadding && 'overflow-y-auto px-6 pt-4',
          )}
        >
          {inner}
        </div>
      )}
      {!alternate && !isEmpty && (
        // Standalone page mode: sticky at the page-wrapper level so the
        // paginator pins to the viewport bottom while the user scrolls
        // through the list. The bar extends edge-to-edge via negative
        // margins that exactly cancel the main scroll-container padding
        // (`px-4 sm:px-6`) so it sits flush against the screen edges with
        // no visible gutter. Right padding (`pr-14 sm:pr-16`) reserves
        // space for the floating AI assistant widget (`fixed bottom-4
        // right-4`, ~40px wide) so pagination buttons never slide under
        // it. A top shadow lifts the bar visually off the table when the
        // user is mid-scroll.
        //
        // Embedded mode (`card: false`, e.g. picker dialog): plain flex
        // child below the scrollable table area. No sticky, no scrollbar
        // gutter interference — the bar spans the host's full width and
        // sits directly above whatever the host renders next (e.g.
        // DialogFooter).
        <div
          className={cn(
            'border-t border-border bg-card py-3',
            f.card
              ? 'sticky bottom-0 -mb-px z-20 -mx-2 mt-0 px-2 pr-14 shadow-[0_-4px_8px_-6px_rgba(0,0,0,0.08)] sm:-mx-6 sm:px-6 sm:pr-16'
              : cn('shrink-0', embedPadding && 'px-6'),
          )}
        >
          <Paginator table={table} total={total} t={t} />
        </div>
      )}
    </div>
  )
}

function SortHeader({
  property,
  state,
  onSort,
}: {
  property: PropertyJSON
  state: 'none' | 'asc' | 'desc'
  onSort(): void
}): React.ReactElement {
  if (!property.isSortable) {
    return <span className="font-semibold">{property.label}</span>
  }
  const Icon = state === 'asc' ? ArrowUp : state === 'desc' ? ArrowDown : ArrowUpDown
  return (
    <button
      type="button"
      onClick={onSort}
      className="-ml-2 inline-flex h-8 items-center gap-1 rounded-md px-2 font-semibold hover:bg-accent hover:text-accent-foreground"
    >
      {property.label}
      <Icon className="size-3.5 opacity-60" />
    </button>
  )
}

function CellContent({
  resourceId,
  recordId,
  property,
  value,
  populated,
  canShow = true,
}: {
  resourceId: string
  recordId: string
  property: PropertyJSON
  value: unknown
  populated?: Record<string, unknown>
  /** Whether this principal may open the record. The id cell is the one place
   *  a row navigates from its own content rather than through `rowTarget`, and
   *  it stops propagation — so it needs the verdict handed to it separately or
   *  it becomes a way around an inert row. */
  canShow?: boolean
}): React.ReactElement {
  if (property.isId) {
    const idText = String(value ?? '')
    const idClassName = 'block truncate font-mono text-xs font-medium text-foreground'
    if (!canShow)
      return (
        <span className={idClassName} title={idText}>
          {idText}
        </span>
      )
    return (
      <Link
        to={{ name: 'show', resourceId, recordId }}
        className={cn(idClassName, 'hover:underline')}
        title={idText}
        onClick={(e) => e.stopPropagation()}
      >
        {idText}
      </Link>
    )
  }
  // m2m properties also set `reference` + `isArray`, but their value is an
  // array of `{ id, ...extras }` objects — not scalar FKs. Hand them off to
  // PropertyDisplay so its dedicated `case 'm2m'` branch can extract ids.
  if (property.reference && property.type !== 'm2m' && value != null && value !== '') {
    if (property.isArray) {
      const ids = Array.isArray(value) ? (value as Array<string | number>) : []
      return (
        <ReferenceLinkList
          resourceId={property.reference}
          recordIds={ids}
          populated={populated}
          populatedKeyPrefix={property.path}
        />
      )
    }
    // The list endpoint pre-populates scalar references in batch
    // (`record.populated[property.path]`), so we hand the inline record to
    // <ReferenceLink> and avoid the per-row `show` request.
    const populatedRecord = populated?.[property.path] as
      { id?: string; title?: string } | undefined
    return (
      <ReferenceLink
        resourceId={property.reference}
        recordId={value as string | number}
        populated={populatedRecord}
      />
    )
  }
  return <PropertyDisplay property={property} value={value} view="list" populated={populated} />
}

function RowActions({
  record,
  resource,
  onView,
  onEdit,
  onDelete,
  onInvokeAction,
  customActions = [],
  t,
}: {
  /** Drives per-row visibility via `record.recordActions` — the server's
   *  `isVisible`/`isAccessible` verdict for this specific row. */
  record: RecordJSON
  /** Principal-wide verdict: `resource.actions` is serialized per admin, so an
   *  action missing here is one the role matrix or api key denies outright. */
  resource: Pick<ResourceJSON, 'actions'> | undefined
  onView(): void
  onEdit(): void
  onDelete(): void
  onInvokeAction?(action: ActionDescriptor): void
  customActions?: ActionDescriptor[]
  t: (key: string, params?: Record<string, string | number>) => string
}): React.ReactElement {
  const rowActions = visibleRecordActions(customActions, record)
  const canShow = isRecordActionAllowed('show', resource, record)
  const canEdit = isRecordActionAllowed('edit', resource, record)
  const canDelete = isRecordActionAllowed('delete', resource, record)
  return (
    <div className="flex justify-end" onClick={(e) => e.stopPropagation()}>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" className="size-8">
            <MoreHorizontal className="size-4" />
            <span className="sr-only">{t('common:openMenu')}</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuLabel>{t('common:actions')}</DropdownMenuLabel>
          {canShow && (
            <DropdownMenuItem onSelect={onView}>
              <Eye className="size-4" /> {t('common:show')}
            </DropdownMenuItem>
          )}
          {canEdit && (
            <DropdownMenuItem onSelect={onEdit}>
              <Pencil className="size-4" /> {t('common:edit')}
            </DropdownMenuItem>
          )}
          {rowActions.length > 0 && (
            <>
              <DropdownMenuSeparator />
              <ActionMenuItems
                actions={rowActions}
                onAction={(action) => onInvokeAction?.(action)}
              />
            </>
          )}
          {canDelete && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onSelect={onDelete}
                className="text-destructive focus:text-destructive"
              >
                <Trash2 className="size-4" /> {t('common:delete')}
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

function ColumnVisibilityMenu({
  table,
  properties,
  t,
  onOrderChange,
}: {
  table: ListTable
  properties: PropertyJSON[]
  onOrderChange?: (order: string[]) => void
  t: (key: string, params?: Record<string, string | number>) => string
}): React.ReactElement {
  const labelMap = new Map(properties.map((p) => [p.path, p.label]))
  const [ordering, setOrdering] = React.useState(false)
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="sm">
            <SlidersHorizontal className="size-4" />
            <span className="hidden sm:inline">{t('common:columns')}</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuLabel>{t('common:toggleColumns')}</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            {table
              .getAllColumns()
              .filter((c) => c.getCanHide())
              .map((column) => (
                <DropdownMenuCheckboxItem
                  key={column.id}
                  checked={column.getIsVisible()}
                  onCheckedChange={(v) => column.toggleVisibility(!!v)}
                  onSelect={(e) => e.preventDefault()}
                >
                  {labelMap.get(column.id) ?? column.id}
                </DropdownMenuCheckboxItem>
              ))}
          </DropdownMenuGroup>
          {onOrderChange && properties.length > 1 && (
            <DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => setOrdering(true)}>
                {t('views:reorder')}
              </DropdownMenuItem>
            </DropdownMenuGroup>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {ordering && onOrderChange && (
        <ColumnOrderDialog
          properties={properties}
          onApply={onOrderChange}
          close={() => setOrdering(false)}
        />
      )}
    </>
  )
}

function Paginator({
  table,
  total,
  t,
}: {
  table: ListTable
  total: number
  t: (key: string, params?: Record<string, string | number>) => string
}): React.ReactElement {
  const { pageIndex, pageSize } = table.state.pagination
  const pageCount = table.getPageCount()
  // Click-and-drag horizontal scroll on the page-buttons row, mirroring the
  // table wrapper. Callback ref returns a cleanup so React 19 detaches the
  // pointer listeners automatically when the row unmounts.
  const paginationScrollRef = React.useCallback((el: HTMLDivElement | null) => {
    if (!el) return
    return attachDragScroll(el)
  }, [])
  const perPageSelect = (
    <Select value={String(pageSize)} onValueChange={(v) => table.setPageSize(Number(v))}>
      <SelectTrigger className="h-8 w-[72px]">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {PAGE_SIZES.map((s) => (
          <SelectItem key={s} value={String(s)}>
            {s}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
  return (
    <div className="flex w-full min-w-0 flex-col gap-3 px-1 sm:flex-row sm:items-center sm:justify-between">
      {/* Top row on mobile (records count + per-page select side-by-side);
          on desktop just the records-count label on the left. */}
      <div className="flex items-center justify-between gap-3 sm:justify-start">
        <div className="text-sm text-muted-foreground">
          {t('common:recordsCount', { count: total })}
        </div>
        {/* Mobile-only per-page select inline with records count. */}
        <div className="sm:hidden">{perPageSelect}</div>
      </div>
      {/* `min-w-0` on the right block is critical: without it, the flex item
          takes its content's intrinsic width on mobile (the buttons row is
          ~460px) and overflows the panel to the left. */}
      <div className="flex min-w-0 flex-col items-center gap-2 sm:flex-row">
        {/* Desktop-only per-page label + select next to the pagination buttons. */}
        <div className="hidden items-center gap-2 sm:flex">
          <span className="text-sm text-muted-foreground">{t('common:rowsPerPage')}</span>
          {perPageSelect}
        </div>
        {/* Page navigation — scrollable + drag-scrollable on narrow screens.
            `max-w-full` clamps to parent width so overflow-x-auto actually
            activates; without it the inner buttons row would expand the
            container instead of scrolling internally. `cursor-grab` hints the
            drag affordance; buttons keep their own `cursor-pointer`. */}
        <div
          ref={paginationScrollRef}
          className="max-w-full cursor-grab overflow-x-auto overflow-y-hidden [scrollbar-width:none]"
        >
          <Pagination
            pageIndex={pageIndex}
            pageCount={pageCount}
            onPageChange={(next) => table.setPageIndex(next)}
            labels={{
              navigation: t('common:pagination'),
              first: t('common:firstPage'),
              previous: t('common:previousPage'),
              next: t('common:nextPage'),
              last: t('common:lastPage'),
            }}
          />
        </div>
      </div>
    </div>
  )
}

// ─── Numeric filter with operator selector ────────────────────────────────────

function NumericFilterField({
  value,
  onChange,
  t,
}: {
  value?: FilterInput
  onChange(v: unknown): void
  t: (key: string, params?: Record<string, string | number>) => string
}): React.ReactElement {
  const parsed = parseNumericFilter(value)
  const [op, setOp] = React.useState<NumericFilterOp>(parsed.op)
  const [from, setFrom] = React.useState(parsed.from)
  const [to, setTo] = React.useState(parsed.to)

  React.useEffect(() => {
    const next = parseNumericFilter(value)
    setOp(next.op)
    setFrom(next.from)
    setTo(next.to)
  }, [value])

  const emit = (nextOp: NumericFilterOp, nextFrom: string, nextTo: string) => {
    setOp(nextOp)
    setFrom(nextFrom)
    setTo(nextTo)
    onChange(encodeNumericFilter(nextOp, nextFrom, nextTo))
  }

  const handleOpChange = (nextOp: NumericFilterOp) => {
    if (NUMERIC_NULLARY.has(nextOp)) {
      emit(nextOp, '', '')
    } else {
      emit(nextOp, from, nextOp === 'between' ? to : '')
    }
  }

  return (
    <div className="space-y-2">
      <Select value={op} onValueChange={(v) => handleOpChange(v as NumericFilterOp)}>
        <SelectTrigger className="h-7 text-xs">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {ALL_NUMERIC_OPS.map((o) => (
            <SelectItem key={o} value={o} className="text-xs">
              {t(`filter:op.${o}`)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {op === 'between' ? (
        <div className="flex gap-2">
          <Input
            type="number"
            className="h-8"
            value={from}
            placeholder={t('common:from')}
            onChange={(e) => emit('between', e.target.value, to)}
          />
          <Input
            type="number"
            className="h-8"
            value={to}
            placeholder={t('common:to')}
            onChange={(e) => emit('between', from, e.target.value)}
          />
        </div>
      ) : !NUMERIC_NULLARY.has(op) ? (
        <Input
          type="number"
          className="h-8"
          value={from}
          placeholder={t('common:any')}
          onChange={(e) => emit(op, e.target.value, '')}
        />
      ) : null}
    </div>
  )
}

// ─── Filter trigger + panel ──────────────────────────────────────────────────

/** How many filter fields the panel mounts per frame. Sized so a chunk fits
 *  comfortably in one frame's budget while still filling the visible part of
 *  the panel on the first couple of frames. */
const FILTER_FIELD_MOUNT_CHUNK = 3

/** Owns the filter sheet's open state, the `F` hotkey and (optionally) the
 *  toolbar trigger button.
 *
 *  The state deliberately lives here rather than in `ResourceListPage`: the
 *  list body is a large tree (a full table plus the mobile card list), so a
 *  toggle stored on the page re-rendered all of it *before* Radix could mount
 *  the sheet, delaying the slide-in by 110-200ms. Keeping it in this leaf means
 *  opening the panel only re-renders the trigger and the panel itself.
 *
 *  Colocating the trigger with the panel is safe because the sheet renders
 *  through a portal, so its position in this tree doesn't affect its layout. */
function FilterControl({
  showTrigger,
  properties,
  filters,
  onChange,
  resourceId,
  t,
}: {
  showTrigger: boolean
  properties: PropertyJSON[]
  filters: ColumnFiltersState
  onChange(next: ColumnFiltersState): void
  resourceId: string
  t: (key: string, params?: Record<string, string | number>) => string
}): React.ReactElement {
  const [open, setOpen] = React.useState(false)
  useHotkey('f', () => setOpen((v) => !v), { description: t('common:filters') })

  return (
    <>
      {showTrigger && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
              <ListFilter className="size-4" />
              <span className="hidden sm:inline">{t('common:filters')}</span>
              {filters.length > 0 && (
                <Badge className="ml-1 h-5 rounded-full px-1.5 text-xs">{filters.length}</Badge>
              )}
            </Button>
          </TooltipTrigger>
          <TooltipContent className="flex items-center gap-1.5">
            <span>{t('common:filters')}</span>
            <Kbd>F</Kbd>
          </TooltipContent>
        </Tooltip>
      )}
      <FilterPanel
        open={open}
        onOpenChange={setOpen}
        properties={properties}
        filters={filters}
        onChange={onChange}
        resourceId={resourceId}
        t={t}
      />
    </>
  )
}

// ─── Filter panel (side sheet) ───────────────────────────────────────────────

function FilterPanel({
  open,
  onOpenChange,
  properties,
  filters,
  onChange,
  resourceId,
  t,
}: {
  open: boolean
  onOpenChange(open: boolean): void
  properties: PropertyJSON[]
  filters: ColumnFiltersState
  onChange(next: ColumnFiltersState): void
  resourceId: string
  t: (key: string, params?: Record<string, string | number>) => string
}): React.ReactElement {
  const [draft, setDraft] = React.useState<ColumnFiltersState>(filters)
  React.useEffect(() => {
    if (open) setDraft(filters)
  }, [open, filters])
  const draftMap = new Map(draft.map((f) => [f.id, f.value]))

  // Every FilterField mounts a Select/Popover primitive and, for low-cardinality
  // string fields, a full checkbox list of distinct values — ~830 DOM nodes and
  // ~170ms of render for a typical resource. Mounting them all in one pass
  // stalled the sheet's slide-in: first while blocking the click handler, then
  // (once deferred) as a single un-interruptible commit mid-animation.
  //
  // So they mount a few per frame instead. Fields not yet mounted render as
  // skeletons of the same shape, and the whole list is in the DOM within a
  // handful of frames — no field is permanently withheld, which keeps
  // find-in-page and label-based queries working.
  const [mountedCount, setMountedCount] = React.useState(0)
  React.useEffect(() => {
    if (!open) {
      setMountedCount(0)
      return
    }
    if (mountedCount >= properties.length) return
    const id = requestAnimationFrame(() => {
      React.startTransition(() => {
        setMountedCount((n) => Math.min(n + FILTER_FIELD_MOUNT_CHUNK, properties.length))
      })
    })
    return () => cancelAnimationFrame(id)
  }, [open, mountedCount, properties.length])

  const setDraftFilter = (id: string, value: unknown) => {
    setDraft((current) => {
      const without = current.filter((f) => f.id !== id)
      return value != null && value !== '' ? [...without, { id, value }] : without
    })
  }

  const setDraftDateFilter = (path: string, value: FilterCriterion | null) => {
    setDraft((current) => {
      const legacyFrom = path + '~~from'
      const legacyTo = path + '~~to'
      const without = current.filter(
        (filter) => filter.id !== path && filter.id !== legacyFrom && filter.id !== legacyTo,
      )
      return value ? [...without, { id: path, value }] : without
    })
  }

  const handleApply = () => {
    onChange(draft)
    onOpenChange(false)
  }

  const handleClearAll = () => {
    setDraft([])
    onChange([])
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        labels={{ close: t('common:close') }}
        side="right"
        className="flex w-full flex-col gap-0 p-0 sm:max-w-md"
        aria-describedby={undefined}
      >
        <SheetHeader className="flex-none flex-row items-center justify-between space-y-0 border-b border-border px-4 py-3 pr-12">
          <div className="flex items-center gap-2">
            <SheetTitle>{t('common:filters')}</SheetTitle>
            {draft.length > 0 && (
              <Badge className="h-5 rounded-full px-1.5 text-xs">{draft.length}</Badge>
            )}
          </div>
          {draft.length > 0 && (
            <Button variant="ghost" size="sm" onClick={handleClearAll}>
              {t('common:clearAll')}
            </Button>
          )}
        </SheetHeader>

        <ScrollArea className="min-h-0 flex-1">
          <div className="space-y-5 px-4 py-4">
            {properties.map((p, i) =>
              i < mountedCount ? (
                <FilterField
                  key={p.path}
                  property={p}
                  value={draftMap.get(p.path) as FilterInput | undefined}
                  onChange={(v) => setDraftFilter(p.path, v)}
                  valueFrom={draftMap.get(p.path + '~~from') as string | undefined}
                  valueTo={draftMap.get(p.path + '~~to') as string | undefined}
                  onDateChange={(v) => setDraftDateFilter(p.path, v)}
                  resourceId={resourceId}
                  t={t}
                />
              ) : (
                <div key={p.path} className="space-y-1.5">
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-8 w-full" />
                </div>
              ),
            )}
          </div>
        </ScrollArea>

        <div className="flex flex-none border-t border-border p-4">
          <Button className="w-full" onClick={handleApply}>
            {t('common:applyFilters')}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  )
}

// ─── Filter field (generic wrapper per property) ─────────────────────────────

function FilterField({
  property,
  value,
  onChange,
  valueFrom,
  valueTo,
  onDateChange,
  resourceId,
  t,
}: {
  property: PropertyJSON
  value: FilterInput | undefined
  onChange(v: unknown): void
  valueFrom?: string
  valueTo?: string
  onDateChange?(v: FilterCriterion | null): void
  resourceId: string
  t: (key: string, params?: Record<string, string | number>) => string
}): React.ReactElement {
  const isDateType = property.type === 'date' || property.type === 'datetime'
  return (
    <div className="space-y-1.5">
      <Label className="text-sm font-medium">{property.label}</Label>
      {isDateType ? (
        <DateFilterField
          mode={property.type as 'date' | 'datetime'}
          value={value}
          legacyFrom={valueFrom}
          legacyTo={valueTo}
          onChange={onDateChange ?? ((next) => onChange(next))}
          t={t}
        />
      ) : (
        <FilterInput
          property={property}
          value={value}
          onChange={onChange}
          resourceId={resourceId}
          t={t}
        />
      )}
    </div>
  )
}

function DateFilterField({
  mode,
  value,
  legacyFrom,
  legacyTo,
  onChange,
  t,
}: {
  mode: 'date' | 'datetime'
  value?: FilterInput
  legacyFrom?: string
  legacyTo?: string
  onChange(v: FilterCriterion | null): void
  t: (key: string, params?: Record<string, string | number>) => string
}): React.ReactElement {
  // The calendar popover needs a date-fns locale of its own — the `t` prop
  // only covers the surrounding labels.
  const { locale: uiLocale } = useI18n()
  const locale = dateFnsLocale(uiLocale)
  const initial = parseDateFilter(
    value ?? encodeDateFilter('between', legacyFrom ?? '', legacyTo ?? '') ?? undefined,
  )
  const [op, setOp] = React.useState<DateFilterOp>(initial.op)
  const [from, setFrom] = React.useState(initial.from)
  const [to, setTo] = React.useState(initial.to)

  React.useEffect(() => {
    const next = parseDateFilter(
      value ?? encodeDateFilter('between', legacyFrom ?? '', legacyTo ?? '') ?? undefined,
    )
    setOp(next.op)
    setFrom(next.from)
    setTo(next.to)
  }, [value, legacyFrom, legacyTo])

  const emit = (nextOp: DateFilterOp, nextFrom: string, nextTo: string) => {
    setOp(nextOp)
    setFrom(nextFrom)
    setTo(nextTo)
    onChange(encodeDateFilter(nextOp, nextFrom, nextTo))
  }

  return (
    <div className="space-y-2">
      <Select value={op} onValueChange={(next) => emit(next as DateFilterOp, from, to)}>
        <SelectTrigger className="h-7 text-xs">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {ALL_DATE_OPS.map((option) => (
              <SelectItem key={option} value={option} className="text-xs">
                {t(`filter:op.${option}`)}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
      {!DATE_NULLARY.has(op) && (
        <div className="flex flex-col gap-2 sm:flex-row">
          <DatePicker
            mode={mode}
            value={from}
            onChange={(next) => emit('between', next, to)}
            aria-label={t('common:from')}
            labels={{ openCalendar: t('common:openCalendar'), time: t('common:time') }}
            locale={locale}
          />
          <DatePicker
            mode={mode}
            value={to}
            onChange={(next) => emit('between', from, next)}
            aria-label={t('common:to')}
            labels={{ openCalendar: t('common:openCalendar'), time: t('common:time') }}
            locale={locale}
          />
        </div>
      )}
    </div>
  )
}

// ─── Filter input (dispatches to type-specific UIs) ──────────────────────────

function FilterInput({
  property,
  value,
  onChange,
  resourceId,
  t,
}: {
  property: PropertyJSON
  value?: FilterInput
  onChange(v: unknown): void
  resourceId: string
  t: (key: string, params?: Record<string, string | number>) => string
}): React.ReactElement {
  // Reference field → combobox backed by the referenced resource's search action
  if (property.reference && !property.isArray) {
    return (
      <ReferenceFilterField
        referenceResourceId={property.reference}
        value={value}
        onChange={onChange}
        t={t}
      />
    )
  }

  // Enum / available values → Select
  if (property.availableValues?.length) {
    return (
      <Select
        value={parseReferenceFilter(value).val || '_any_'}
        onValueChange={(v) => onChange(v === '_any_' ? null : encodeReferenceFilter('eq', v))}
      >
        <SelectTrigger className="h-8">
          <SelectValue placeholder={t('common:any')} />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="_any_">{t('common:any')}</SelectItem>
          {property.availableValues.map((opt) => (
            <SelectItem key={opt.value} value={opt.value}>
              {opt.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    )
  }

  switch (property.type) {
    case 'boolean':
      return (
        <Select
          value={parseReferenceFilter(value).val || '_any_'}
          onValueChange={(v) => onChange(v === '_any_' ? null : encodeReferenceFilter('eq', v))}
        >
          <SelectTrigger className="h-8">
            <SelectValue placeholder={t('common:any')} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="_any_">{t('common:any')}</SelectItem>
            <SelectItem value="true">{t('common:yes')}</SelectItem>
            <SelectItem value="false">{t('common:no')}</SelectItem>
          </SelectContent>
        </Select>
      )
    case 'number':
    case 'float':
    case 'money':
    case 'currency':
      return <NumericFilterField value={value} onChange={onChange} t={t} />
    default:
      return (
        <StringFilterField
          property={property}
          value={value}
          onChange={onChange}
          resourceId={resourceId}
          t={t}
        />
      )
  }
}

// ─── String filter with operator selector + value picker ─────────────────────

function ReferenceFilterField({
  referenceResourceId,
  value,
  onChange,
  t,
}: {
  referenceResourceId: string
  value?: FilterInput
  onChange(v: unknown): void
  t: (key: string, params?: Record<string, string | number>) => string
}): React.ReactElement {
  const parsed = parseReferenceFilter(value)
  const [op, setOp] = React.useState<ReferenceFilterOp>(parsed.op)
  const [selected, setSelected] = React.useState(parsed.val)

  React.useEffect(() => {
    const next = parseReferenceFilter(value)
    setOp(next.op)
    setSelected(next.val)
  }, [value])

  const emit = (nextOp: ReferenceFilterOp, nextValue: string) => {
    setOp(nextOp)
    setSelected(nextValue)
    onChange(encodeReferenceFilter(nextOp, nextValue))
  }

  return (
    <div className="space-y-2">
      <Select
        value={op}
        onValueChange={(next) =>
          emit(next as ReferenceFilterOp, REFERENCE_NULLARY.has(next) ? '' : selected)
        }
      >
        <SelectTrigger className="h-7 text-xs">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {ALL_REFERENCE_OPS.map((option) => (
              <SelectItem key={option} value={option} className="text-xs">
                {t(`filter:op.${option}`)}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
      {!REFERENCE_NULLARY.has(op) && (
        <ReferenceCombobox
          referenceResourceId={referenceResourceId}
          value={selected || null}
          onChange={(next) => emit(op, next == null ? '' : String(next))}
          placeholder={t('common:any')}
        />
      )}
    </div>
  )
}

function StringFilterField({
  property,
  value,
  onChange,
  resourceId,
  t,
}: {
  property: PropertyJSON
  value?: FilterInput
  onChange(v: unknown): void
  resourceId: string
  t: (key: string, params?: Record<string, string | number>) => string
}): React.ReactElement {
  const parsed = parseFilterString(value)
  const [op, setOp] = React.useState<StringFilterOp>(parsed.op)
  const [val, setVal] = React.useState(parsed.val)

  // Sync local state when external value changes (e.g. from URL update).
  React.useEffect(() => {
    const next = parseFilterString(value)
    setOp(next.op)
    setVal(next.val)
  }, [value])

  // Auto-detect: fetch distinct values to see if field is low-cardinality.
  const { data: distinctData } = useDistinctValues(resourceId, property.path, {
    limit: 101,
  })
  const isLowCardinality = distinctData != null && !distinctData.hasMore
  const distinctValues = distinctData?.values ?? []

  // Default to "is one of" only for fields with few distinct values; fields with
  // more choices default to "contains" (free-text) since a long checkbox list is
  // unwieldy. An *empty* distinct list is not "low cardinality" — adapters
  // return no values for non-string columns (uuid, FK ids), and switching those
  // to a checkbox picker with nothing to check leaves the user unable to type
  // the value they came to filter by.
  const shouldDefaultToOneOf =
    isLowCardinality && distinctValues.length > 0 && distinctValues.length <= ONE_OF_DEFAULT_MAX

  // If few distinct values, no existing filter, and default op (co with empty
  // val): auto-switch to "is one of" mode to match Metabase behavior.
  const autoSwitchedRef = React.useRef(false)
  React.useEffect(() => {
    if (autoSwitchedRef.current) return
    if (shouldDefaultToOneOf && !value && op === 'co' && val === '') {
      autoSwitchedRef.current = true
      setOp('in')
    }
  }, [shouldDefaultToOneOf, value, op, val])

  const emit = (nextOp: StringFilterOp, nextVal: string) => {
    setOp(nextOp)
    setVal(nextVal)
    onChange(encodeFilter(nextOp, nextVal))
  }

  const handleOpChange = (nextOp: StringFilterOp) => {
    if (NULLARY_OPS.has(nextOp)) {
      emit(nextOp, '')
    } else if (nextOp === 'in') {
      // Switching to multi-select: clear text value
      emit(nextOp, '')
    } else {
      // Switching from multi-select to text: clear value
      emit(nextOp, op === 'in' ? '' : val)
    }
  }

  return (
    <div className="space-y-2">
      {/* Operator selector */}
      <Select value={op} onValueChange={(v) => handleOpChange(v as StringFilterOp)}>
        <SelectTrigger className="h-7 text-xs">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {ALL_STRING_OPS.map((o) => (
            <SelectItem key={o} value={o} className="text-xs">
              {t(`filter:op.${o}`)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {/* Value input based on operator */}
      {op === 'in' ? (
        <FilterValuePicker
          resourceId={resourceId}
          field={property.path}
          selected={parsed.values}
          onChange={(selected) => {
            setOp('in')
            setVal('')
            onChange(encodeInFilterValues(selected))
          }}
          preloadedValues={isLowCardinality ? distinctValues : undefined}
          t={t}
        />
      ) : !NULLARY_OPS.has(op) ? (
        <Input
          className="h-8"
          value={val}
          placeholder={t('common:filterPlaceholder')}
          onChange={(e) => emit(op, e.target.value)}
        />
      ) : null}
    </div>
  )
}

// ─── Value picker (checkbox list with search, Metabase-style) ────────────────

function FilterValuePicker({
  resourceId,
  field,
  selected,
  onChange,
  preloadedValues,
  t,
}: {
  resourceId: string
  field: string
  selected: string[]
  onChange(selected: string[]): void
  /** Pre-fetched values for low-cardinality fields (avoids duplicate request). */
  preloadedValues?: string[]
  t: (key: string, params?: Record<string, string | number>) => string
}): React.ReactElement {
  const [search, setSearch] = React.useState('')
  const selectedSet = React.useMemo(() => new Set(selected), [selected])

  // Fetch values from server (skipped when preloaded values are available).
  const needsServerSearch = preloadedValues == null
  const { data: serverData, isLoading } = useDistinctValues(resourceId, field, {
    search: needsServerSearch ? search : undefined,
    limit: 100,
    enabled: needsServerSearch,
  })

  // Client-side filter when using preloaded values, falling back to the
  // server-fetched distinct values otherwise.
  const displayValues = React.useMemo(() => {
    const allValues = preloadedValues ?? serverData?.values ?? []
    if (!preloadedValues || !search) return allValues
    const lower = search.toLowerCase()
    return allValues.filter((v) => v.toLowerCase().includes(lower))
  }, [preloadedValues, serverData?.values, search])

  const toggle = (val: string) => {
    if (selectedSet.has(val)) {
      onChange(selected.filter((v) => v !== val))
    } else {
      onChange([...selected, val])
    }
  }

  const handleSelectAll = () => {
    const allSelected = displayValues.length > 0 && displayValues.every((v) => selectedSet.has(v))
    if (allSelected) {
      // Deselect all currently visible values
      const visibleSet = new Set(displayValues)
      onChange(selected.filter((v) => !visibleSet.has(v)))
    } else {
      const allSet = new Set([...selected, ...displayValues])
      onChange(Array.from(allSet))
    }
  }

  return (
    <div className="space-y-2">
      {/* Search input */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          className="h-7 pl-7 text-xs"
          value={search}
          placeholder={t('filter:searchValues')}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {/* Select all */}
      {displayValues.length > 0 && (
        <div
          role="checkbox"
          aria-checked={
            displayValues.length > 0 && displayValues.every((v) => selectedSet.has(v))
              ? true
              : displayValues.some((v) => selectedSet.has(v))
                ? 'mixed'
                : false
          }
          tabIndex={0}
          className="flex w-full cursor-pointer items-center gap-2 rounded px-1 py-0.5 text-xs text-muted-foreground hover:text-foreground"
          onClick={handleSelectAll}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              handleSelectAll()
            }
          }}
        >
          <Checkbox
            className="pointer-events-none size-3.5"
            tabIndex={-1}
            aria-hidden="true"
            checked={
              displayValues.length > 0 && displayValues.every((v) => selectedSet.has(v))
                ? true
                : displayValues.some((v) => selectedSet.has(v))
                  ? 'indeterminate'
                  : false
            }
          />
          {t('filter:selectAll')}
        </div>
      )}

      {/* Value list */}
      <div className="max-h-48 overflow-y-auto">
        <div className="space-y-0.5">
          {isLoading && !preloadedValues ? (
            <div className="py-2 text-center text-xs text-muted-foreground">
              {t('common:loading')}
            </div>
          ) : displayValues.length === 0 ? (
            <div className="py-2 text-center text-xs text-muted-foreground">
              {t('filter:noValues')}
            </div>
          ) : (
            displayValues.map((v) => (
              <div
                key={v}
                role="checkbox"
                aria-checked={selectedSet.has(v)}
                tabIndex={0}
                className="flex w-full cursor-pointer items-center gap-2 rounded px-1 py-0.5 text-left text-sm hover:bg-accent"
                onClick={() => toggle(v)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    toggle(v)
                  }
                }}
              >
                <Checkbox
                  className="pointer-events-none size-3.5"
                  tabIndex={-1}
                  aria-hidden="true"
                  checked={selectedSet.has(v)}
                />
                <span className="truncate">{v}</span>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Selected count */}
      {selected.length > 0 && (
        <div className="text-xs text-muted-foreground">
          {t('common:selectedCount', { count: selected.length })}
        </div>
      )}
    </div>
  )
}

// ─── Per-column filter popover in table header ───────────────────────────────
// A magnifying-glass icon sits next to the sort label. Clicking it opens a
// Popover with the same full filter controls as the side panel (FilterField).
// The icon is highlighted when a filter for this column is active.
function ColumnFilterPopover({
  property,
  getFilters,
  onApply,
  resourceId,
  t,
}: {
  property: PropertyJSON
  getFilters(): ColumnFiltersState
  onApply(updates: Record<string, FilterInput | null>): void
  resourceId: string
  t: (key: string, params?: Record<string, string | number>) => string
}): React.ReactElement {
  const [open, setOpen] = React.useState(false)
  const isDateType = property.type === 'date' || property.type === 'datetime'

  const [value, setValue] = React.useState<FilterInput | undefined>()
  const [valueFrom, setValueFrom] = React.useState('')
  const [valueTo, setValueTo] = React.useState('')

  // Initialise draft from current URL filters each time the popover opens.
  React.useEffect(() => {
    if (!open) return
    const map = new Map(getFilters().map((f) => [f.id, f.value as FilterInput | undefined]))
    if (isDateType) {
      const legacyFrom = map.get(property.path + '~~from')
      const legacyTo = map.get(property.path + '~~to')
      const from = typeof legacyFrom === 'string' ? legacyFrom : ''
      const to = typeof legacyTo === 'string' ? legacyTo : ''
      setValue(map.get(property.path) ?? encodeDateFilter('between', from, to) ?? undefined)
      setValueFrom(from)
      setValueTo(to)
    } else {
      setValue(map.get(property.path))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  // Icon is highlighted when any filter for this property is set.
  const isActive = (() => {
    const map = new Map(getFilters().map((f) => [f.id, f.value]))
    return isDateType
      ? !!(
          map.get(property.path) ||
          map.get(property.path + '~~from') ||
          map.get(property.path + '~~to')
        )
      : !!map.get(property.path)
  })()

  const handleApply = () => {
    const updates: Record<string, FilterInput | null> = {}
    if (isDateType) {
      updates[property.path] = value ?? null
      updates[property.path + '~~from'] = null
      updates[property.path + '~~to'] = null
    } else {
      updates[property.path] = value ?? null
    }
    onApply(updates)
    setOpen(false)
  }

  const handleClear = () => {
    const updates: Record<string, FilterInput | null> = {}
    if (isDateType) {
      updates[property.path] = null
      updates[property.path + '~~from'] = null
      updates[property.path + '~~to'] = null
    } else {
      updates[property.path] = null
    }
    onApply(updates)
    setOpen(false)
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            'inline-flex h-6 w-6 shrink-0 items-center justify-center rounded hover:bg-accent',
            isActive ? 'text-primary' : 'text-muted-foreground opacity-50 hover:opacity-100',
          )}
          aria-label={t('common:filter', { label: property.label })}
        >
          <ListFilter className="size-3.5" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        className="max-h-[var(--radix-popover-content-available-height)] w-72 overflow-y-auto overscroll-contain border-border p-3"
        align="start"
      >
        <div className="space-y-3">
          <FilterField
            property={property}
            value={value}
            onChange={(v) => setValue((v as FilterInput | null) ?? undefined)}
            valueFrom={valueFrom}
            valueTo={valueTo}
            onDateChange={(next) => setValue(next ?? undefined)}
            resourceId={resourceId}
            t={t}
          />
          <div className="flex gap-2">
            <Button size="sm" className="flex-1" onClick={handleApply}>
              {t('common:apply')}
            </Button>
            <Button size="sm" variant="outline" onClick={handleClear}>
              {t('common:clear')}
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}

// ─── Mobile record card ──────────────────────────────────────────────────────
// Renders a single record as a tap-to-open card with a header (avatar + title +
// id), a 2-column grid of property values, and a contextual menu.
function RecordCard({
  record,
  properties,
  resourceId,
  resource,
  showSelect,
  useVisibleTitle,
  selected,
  onToggleSelect,
  onView,
  onEdit,
  onDelete,
  openTarget,
  customActions = [],
  onInvokeAction,
  t,
}: {
  record: RecordJSON
  properties: PropertyJSON[]
  resourceId: string
  resource: Pick<ResourceJSON, 'actions'> | undefined
  showSelect: boolean
  useVisibleTitle: boolean
  selected: boolean
  onToggleSelect(value: boolean): void
  onView(): void
  onEdit(): void
  onDelete(): void
  /** Where tapping the card body goes — `null` when this admin may neither
   *  edit nor view the record, which makes the card inert. */
  openTarget: Route | null
  customActions?: ActionDescriptor[]
  onInvokeAction?(action: ActionDescriptor): void
  t: (key: string, params?: Record<string, string | number>) => string
}): React.ReactElement {
  const openInNewTab = useOpenInNewTab()
  const navigate = useNavigate()
  const idProperty = properties.find((p) => p.isId)
  const visibleTitle = useVisibleTitle
    ? properties.find((p) => !p.isId && String(record.params[p.path] ?? '') === record.title)
    : undefined
  const titleProperty = visibleTitle ?? properties.find((p) => !p.isId && p.type === 'string')
  const titleText =
    (!useVisibleTitle && record.title) ||
    (titleProperty ? String(record.params[titleProperty.path] ?? '') : '') ||
    (idProperty || !useVisibleTitle ? `#${record.id}` : t('views:row'))

  // Body shows non-id, non-title properties. On mobile we want maximum
  // information density, so render up to 8 — enough to surface most fields
  // without scrolling each card.
  const bodyProps = properties.filter((p) => !p.isId && p.path !== titleProperty?.path).slice(0, 8)

  // Card uses a clickable div (not <button>) because it nests interactive
  // children (the RowActions DropdownMenuTrigger and reference links). HTML
  // forbids button-in-button. Behavior is mirrored from the desktop TableRow.
  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      const target = e.target as HTMLElement
      if (target.closest('a, button, [role="menuitem"]')) return
      if (!openTarget) return
      e.preventDefault()
      navigate(openTarget)
    }
  }
  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement
    if (target.closest('a, button, [role="menuitem"]')) return
    if (openTarget) navigate(openTarget)
  }
  const handleAuxClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 1) return
    const target = e.target as HTMLElement
    if (target.closest('a, button, [role="menuitem"]')) return
    if (!openTarget) return
    e.preventDefault()
    openInNewTab(openTarget)
  }
  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 1) return
    const target = e.target as HTMLElement
    if (target.closest('a, button, [role="menuitem"]')) return
    e.preventDefault()
  }
  return (
    <div
      // An inert card is not a button: without a destination it must not be
      // announced as one, nor invite a tap it cannot honour.
      {...(openTarget ? { role: 'button', tabIndex: 0 } : {})}
      onClick={handleClick}
      onAuxClick={handleAuxClick}
      onMouseDown={handleMouseDown}
      onKeyDown={handleKeyDown}
      data-state={selected ? 'selected' : undefined}
      className={cn(
        'block w-full rounded-lg border border-border bg-card p-2.5 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring data-[state=selected]:border-primary/50 data-[state=selected]:bg-primary/5',
        openTarget && 'cursor-pointer hover:bg-accent/40',
      )}
    >
      <div className="flex items-start gap-2">
        {showSelect && (
          <div className="flex flex-none items-center pt-0.5" onClick={(e) => e.stopPropagation()}>
            <Checkbox
              checked={selected}
              onCheckedChange={(v) => onToggleSelect(!!v)}
              aria-label={t('common:selectRow')}
            />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-semibold leading-tight">{titleText}</div>
              {idProperty && (
                <div className="truncate text-[11px] leading-tight text-muted-foreground">
                  #{String(record.params[idProperty.path] ?? record.id)}
                </div>
              )}
            </div>
            <RowActions
              record={record}
              resource={resource}
              onView={onView}
              onEdit={onEdit}
              onDelete={onDelete}
              customActions={customActions}
              onInvokeAction={onInvokeAction}
              t={t}
            />
          </div>
          {bodyProps.length > 0 && (
            <div className="mt-2 grid grid-cols-2 gap-x-2 gap-y-1.5">
              {bodyProps.map((p) => (
                <div key={p.path} className="min-w-0">
                  <div className="truncate text-[10px] uppercase tracking-wide leading-tight text-muted-foreground">
                    {p.label}
                  </div>
                  <div className="truncate text-sm leading-tight">
                    <CellContent
                      resourceId={resourceId}
                      recordId={record.id}
                      property={p}
                      value={record.params[p.path]}
                      populated={record.populated}
                      canShow={isRecordActionAllowed('show', resource, record)}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
