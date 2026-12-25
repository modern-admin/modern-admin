import * as React from 'react'
import {
  Plus,
  Database,
  BarChart2,
  FolderPlus,
  Pencil,
  Trash2,
  LayoutGrid,
  Check,
  X,
} from 'lucide-react'
import {
  Alert,
  AlertDescription,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  cn,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  Input,
  Skeleton,
  Tabs,
  TabsList,
  TabsTrigger,
} from '@modern-admin/ui'
import { useResources, useCurrentUser } from '../hooks.js'
import { useI18n } from '../i18n.js'
import { Link, useNavigate, useRoute } from '../router.js'
import { useDashboardCharts, ServerDashboardStore } from '../use-dashboard-charts.js'
import { useAdminClient } from '../provider.js'
import { useDialogs } from '../dialogs.js'
import type { ChartWidgetProps } from '../components/chart-widget.js'
import { ChartBuilderDialog } from '../components/chart-builder-dialog.js'
import { GroupSettingsDialog } from '../components/group-settings-dialog.js'
import { DashboardGrid } from '../components/dashboard-grid.js'
import { dashboardLayout, type Tile } from '../dashboard/layout.js'
import { MoveChartDialog } from '../components/move-chart-dialog.js'
import type { ChartDef, ChartGroup } from '@modern-admin/core'

// ChartWidget statically pulls in Recharts (via ui's TimeSeriesChart/KpiCard).
// Split it into its own async chunk so the dashboard's charting library never
// loads until a chart is actually rendered — dashboards with no charts (and
// the initial home-page paint) skip the Recharts payload entirely.
const ChartWidgetImpl = React.lazy(() =>
  import('../components/chart-widget.js').then((m) => ({ default: m.ChartWidget })),
)

function LazyChartWidget(props: ChartWidgetProps): React.ReactElement {
  return (
    <React.Suspense fallback={<Skeleton className="h-full min-h-28 w-full rounded-md" />}>
      <ChartWidgetImpl {...props} />
    </React.Suspense>
  )
}

export function HomePage(): React.ReactElement {
  const { t } = useI18n()
  const route = useRoute()
  const navigate = useNavigate()
  const resources = useResources()
  const { user } = useCurrentUser()
  const adminClient = useAdminClient()
  const dialogs = useDialogs()
  // Use server-backed store so charts persist across devices/browsers.
  // Falls back gracefully when configStore is not configured server-side.
  const serverStore = React.useMemo(() => new ServerDashboardStore(adminClient), [adminClient])
  const {
    charts,
    groups,
    addChart,
    updateChart,
    removeChart,
    addGroup,
    updateGroup,
    removeGroup,
    saveLayout,
    persistenceError,
    reload,
  } = useDashboardCharts({
    userId: user?.id ?? null,
    store: serverStore,
  })

  // Only show resources explicitly visible in navigation (same rule as sidebar).
  const navResources = React.useMemo(
    () => resources.filter((r) => r.navigation !== null),
    [resources],
  )

  const [resourceSearch, setResourceSearch] = React.useState('')
  const matchingResources = React.useMemo(() => {
    const query = resourceSearch.trim().toLocaleLowerCase()
    if (!query) return navResources
    return navResources.filter((resource) =>
      [resource.name, resource.id].some((value) => value.toLocaleLowerCase().includes(query)),
    )
  }, [navResources, resourceSearch])

  const [building, setBuilding] = React.useState(false)
  const [editingId, setEditingId] = React.useState<string | null>(null)
  // null = no dialog; 'new' = create; ChartGroup = edit-existing.
  const [groupDialog, setGroupDialog] = React.useState<ChartGroup | 'new' | null>(null)
  const requestedGroupId = route.name === 'home' ? route.groupId : undefined
  const activeGroup = groups.find((group) => group.id === requestedGroupId) ?? groups[0]
  const activeGroupId = activeGroup?.id
  const setActiveGroupId = (groupId: string): void => navigate({ name: 'home', groupId })
  const groupTabsRef = React.useRef<HTMLDivElement>(null)

  React.useEffect(() => {
    const list = groupTabsRef.current
    const selected = list?.querySelector('[role="tab"][aria-selected="true"]')
    if (!list || !selected) return

    const viewport = list.getBoundingClientRect()
    const tab = selected.getBoundingClientRect()
    if (tab.left < viewport.left) {
      list.scrollLeft += tab.left - viewport.left
    } else if (tab.right > viewport.right) {
      list.scrollLeft += Math.min(tab.right - viewport.right, tab.left - viewport.left)
    }
  }, [activeGroupId])

  // Chart being moved — null when dialog is closed.
  const [movingChart, setMovingChart] = React.useState<ChartDef | null>(null)

  const editingChart = editingId ? charts.find((c) => c.id === editingId) : undefined

  // Build the chart bucket for the active group: charts whose `groupId`
  // matches OR (fallback) ungrouped charts when the active group is the
  // first one. Sorted by `order` then `createdAt`.
  const firstGroupId = groups[0]?.id ?? null
  const visibleCharts = React.useMemo(() => {
    if (groups.length === 0) return [...charts].sort(byChartOrder)
    if (!activeGroupId) return []
    const filtered = charts.filter((c) => {
      if (c.groupId) return c.groupId === activeGroupId
      // Ungrouped charts default into the first group so they remain visible.
      return activeGroupId === firstGroupId
    })
    return filtered.sort(byChartOrder)
  }, [charts, groups.length, activeGroupId, firstGroupId])

  const layout = React.useMemo(() => dashboardLayout(visibleCharts), [visibleCharts])
  const [draft, setDraft] = React.useState<Tile[] | null>(null)
  const [saving, setSaving] = React.useState(false)
  const [saveError, setSaveError] = React.useState(false)
  React.useEffect(() => setDraft(null), [layout])
  const commitLayout = async (): Promise<void> => {
    if (!draft) return
    setSaving(true)
    setSaveError(false)
    try {
      await saveLayout(draft)
      setDraft(null)
    } catch {
      setSaveError(true)
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteChart = async (chart: ChartDef): Promise<void> => {
    const ok = await dialogs.confirm({
      title: t('chart:deleteChartConfirm'),
      description: t('chart:deleteChartConfirmHint'),
      confirmLabel: t('common:delete'),
      destructive: true,
    })
    if (ok) removeChart(chart.id)
  }

  const handleDeleteGroup = async (group: ChartGroup): Promise<void> => {
    const count = charts.filter((c) => {
      if (c.groupId) return c.groupId === group.id
      // Ungrouped charts also belong to the first group at display time.
      return group.id === firstGroupId
    }).length
    const ok = await dialogs.confirm({
      title: t('chart:deleteGroupConfirm'),
      description: t('chart:deleteGroupConfirmHint').replace('{count}', String(count)),
      confirmLabel: t('common:delete'),
      destructive: true,
    })
    if (ok) removeGroup(group.id)
  }

  return (
    <div className="space-y-3 sm:space-y-6">
      {/* ── Dashboard charts ──────────────────────────────────────── */}
      <Card>
        <CardHeader
          className={cn(
            'flex flex-row flex-wrap items-center justify-between gap-2 p-3 pb-2 sm:p-6 sm:pb-2',
            draft && 'sticky top-0 z-10 rounded-t-lg bg-card',
          )}
        >
          <CardTitle>{t('chart:dashboard')}</CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            {draft ? (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={saving}
                  onClick={() => setDraft(null)}
                >
                  <X data-icon="inline-start" />
                  {t('common:cancel')}
                </Button>
                <Button size="sm" loading={saving} onClick={() => void commitLayout()}>
                  <Check data-icon="inline-start" />
                  {t('common:save')}
                </Button>
              </>
            ) : (
              <>
                {!!layout.length && (
                  <Button
                    size="sm"
                    variant="outline"
                    aria-label={t('dashboard:editLayout')}
                    onClick={() => {
                      setSaveError(false)
                      setDraft(layout)
                    }}
                  >
                    <LayoutGrid data-icon="inline-start" />
                    <span className="hidden sm:inline">{t('dashboard:editLayout')}</span>
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  aria-label={t('chart:addGroup')}
                  onClick={() => setGroupDialog('new')}
                >
                  <FolderPlus className="size-4" />
                  <span className="hidden sm:inline ml-1.5">{t('chart:addGroup')}</span>
                </Button>
                <Button
                  size="sm"
                  aria-label={t('chart:addChart')}
                  onClick={() => setBuilding(true)}
                  disabled={navResources.length === 0}
                >
                  <Plus className="size-4" />
                  <span className="hidden sm:inline ml-1.5">{t('chart:addChart')}</span>
                </Button>
              </>
            )}
          </div>
        </CardHeader>
        <CardContent className="p-3 pt-0 sm:p-6 sm:pt-0">
          {persistenceError && (
            <Alert className="mb-3" variant="destructive">
              <AlertDescription>
                {t(
                  persistenceError === 'conflict'
                    ? 'dashboard:conflict'
                    : persistenceError === 'load'
                      ? 'dashboard:loadError'
                      : persistenceError === 'unavailable'
                        ? 'dashboard:storageUnavailable'
                        : 'toast:saveFailed',
                )}
                {(persistenceError === 'conflict' || persistenceError === 'load') && (
                  <Button variant="outline" size="sm" onClick={reload}>
                    {t('common:refresh')}
                  </Button>
                )}
              </AlertDescription>
            </Alert>
          )}
          {groups.length > 0 && activeGroupId && (
            <Tabs value={activeGroupId} onValueChange={(v) => setActiveGroupId(v)} className="mb-4">
              <div className="flex items-end justify-between gap-2">
                <TabsList ref={groupTabsRef} className="flex-1 flex-nowrap overflow-x-auto">
                  {groups.map((g) => (
                    <TabsTrigger
                      className="mb-0 max-w-none shrink-0 whitespace-nowrap"
                      disabled={!!draft}
                      key={g.id}
                      value={g.id}
                    >
                      {g.name}
                    </TabsTrigger>
                  ))}
                </TabsList>
                {activeGroup && !draft && (
                  <div className="mb-1 flex shrink-0 items-center gap-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setGroupDialog(activeGroup)}
                      aria-label={t('chart:editGroup')}
                    >
                      <Pencil className="size-3.5" />
                      <span className="hidden sm:inline ml-1.5">{t('chart:editGroup')}</span>
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => void handleDeleteGroup(activeGroup)}
                      aria-label={t('chart:deleteGroup')}
                    >
                      <Trash2 className="size-3.5" />
                      <span className="hidden sm:inline ml-1.5">{t('chart:deleteGroup')}</span>
                    </Button>
                  </div>
                )}
              </div>
            </Tabs>
          )}

          {visibleCharts.length === 0 ? (
            <Empty className="border-0 py-4">
              <EmptyHeader>
                <EmptyMedia>
                  <BarChart2 />
                </EmptyMedia>
                <EmptyTitle>{t('chart:noCharts')}</EmptyTitle>
                <EmptyDescription>{t('chart:noChartsHint')}</EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <>
              {draft && (
                <p className="mb-3 text-sm text-muted-foreground">{t('dashboard:layoutHint')}</p>
              )}
              {draft && saveError && (
                <Alert className="mb-3" variant="destructive">
                  <AlertDescription>{t('dashboard:layoutError')}</AlertDescription>
                </Alert>
              )}
              <DashboardGrid
                charts={visibleCharts}
                tiles={draft ?? layout}
                editing={!!draft}
                saving={saving}
                onChange={setDraft}
                renderChart={(c, fill) => (
                  <LazyChartWidget
                    config={c}
                    fill={fill}
                    editingLayout={!!draft}
                    onEdit={() => setEditingId(c.id)}
                    onDelete={() => void handleDeleteChart(c)}
                    onMove={() => setMovingChart(c)}
                    onOpenRecords={(resourceId, filters) =>
                      navigate({ name: 'list', resourceId, query: { filters } })
                    }
                    onUpdate={(input) => updateChart(c.id, input)}
                  />
                )}
              />
            </>
          )}
        </CardContent>
      </Card>

      {/* ── Resources list ────────────────────────────────────────── */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle>{t('common:resources')}</CardTitle>
          {navResources.length > 0 && (
            <div className="w-full sm:w-64">
              <Input
                type="search"
                value={resourceSearch}
                onChange={(event) => setResourceSearch(event.target.value)}
                placeholder={t('home:searchResources')}
                aria-label={t('home:searchResources')}
                onClear={() => setResourceSearch('')}
                labels={{ clear: t('common:clear') }}
              />
            </div>
          )}
        </CardHeader>
        <CardContent>
          {navResources.length === 0 ? (
            <Empty className="border-0">
              <EmptyHeader>
                <EmptyMedia>
                  <Database />
                </EmptyMedia>
                <EmptyTitle>{t('common:noRecords')}</EmptyTitle>
                <EmptyDescription>
                  {t('common:noRecordsHint', { resource: 'resource' })}
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : matchingResources.length === 0 ? (
            <Empty className="border-0">
              <EmptyHeader>
                <EmptyMedia>
                  <Database />
                </EmptyMedia>
                <EmptyTitle>{t('home:noMatchingResources')}</EmptyTitle>
              </EmptyHeader>
            </Empty>
          ) : (
            <ul className="grid gap-2 sm:grid-cols-2 md:grid-cols-3">
              {matchingResources.map((r) => (
                <li key={r.id}>
                  <Link
                    to={{ name: 'list', resourceId: r.id }}
                    className="block rounded-md border border-border bg-card p-4 hover:border-primary/40 hover:shadow-sm transition-shadow"
                  >
                    <div className="font-semibold">{r.name}</div>
                    {r.name !== r.id && <div className="text-xs text-muted-foreground">{r.id}</div>}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* ── Chart builder dialog ──────────────────────────────────── */}
      {building && (
        <ChartBuilderDialog
          onSave={(input) => {
            // New charts inherit the active group so the user sees them in
            // the tab they were on. The hook also auto-falls back to the
            // first group if `groupId` is undefined.
            addChart(activeGroupId ? { ...input, groupId: activeGroupId } : input)
            setBuilding(false)
          }}
          onClose={() => setBuilding(false)}
        />
      )}
      {editingChart && (
        <ChartBuilderDialog
          initial={editingChart}
          onSave={(input) => {
            updateChart(editingChart.id, input)
            setEditingId(null)
          }}
          onClose={() => setEditingId(null)}
        />
      )}

      {/* ── Move chart dialog ─────────────────────────────────────── */}
      {movingChart && (
        <MoveChartDialog
          groups={groups}
          initialGroupId={movingChart.groupId}
          onSave={({ groupId }) => {
            if (groupId !== (movingChart.groupId ?? firstGroupId)) {
              updateChart(movingChart.id, { ...movingChart, groupId, layout: undefined, order: 0 })
            }
            setMovingChart(null)
          }}
          onClose={() => setMovingChart(null)}
          onCreateGroup={() => {
            setMovingChart(null)
            setGroupDialog('new')
          }}
        />
      )}

      {/* ── Group settings dialog ─────────────────────────────────── */}
      {groupDialog && (
        <GroupSettingsDialog
          initial={groupDialog === 'new' ? undefined : groupDialog}
          onSave={(input) => {
            if (groupDialog === 'new') {
              const newId = addGroup(input)
              setActiveGroupId(newId)
            } else {
              updateGroup(groupDialog.id, input)
            }
            setGroupDialog(null)
          }}
          onClose={() => setGroupDialog(null)}
        />
      )}
    </div>
  )
}

/** Sort charts within a group: by `order` asc, ties broken by `createdAt`. */
function byChartOrder(a: ChartDef, b: ChartDef): number {
  if (a.order !== b.order) return a.order - b.order
  return a.createdAt.localeCompare(b.createdAt)
}
