import * as React from 'react'
import { A2uiSurface, createBinderlessComponentImplementation } from '@a2ui/react'
import { Catalog, MessageProcessor } from '@a2ui/web_core'
import { CommonSchemas } from '@a2ui/web_core/v1_0'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  dashboardLayout,
  diffSnapshots,
  type DashboardBlob,
  type ChartDef,
  type ChartGroup,
} from '@modern-admin/core'
import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
  DiffView,
  Spinner,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@modern-admin/ui'
import {
  ChartColumn,
  Check,
  ChevronRight,
  Eye,
  Layers,
  LayoutDashboard,
  Undo2,
  X,
} from 'lucide-react'
import { AdminApiError, type AiDashboardReview, type DashboardReviewAction } from '../client.js'
import { useI18n } from '../i18n.js'
import { useAdminClient } from '../provider.js'
import { emitDashboardReload } from '../use-dashboard-charts.js'
import { ChartWidget } from './chart-widget.js'
import { DashboardGrid } from './dashboard-grid.js'

const byOrder = (a: ChartGroup | ChartDef, b: ChartGroup | ChartDef) =>
  a.order - b.order || a.createdAt.localeCompare(b.createdAt)
const noop = () => {}

function Board({ blob, changed }: { blob: DashboardBlob; changed: Set<string> }) {
  const { t } = useI18n()
  const groups = [...blob.groups].sort(byOrder)
  const render = (id?: string) => {
    const charts = blob.charts
      .filter((c) => !id || (c.groupId ?? groups[0]?.id) === id)
      .sort(byOrder)
    return charts.length ? (
      <DashboardGrid
        charts={charts}
        tiles={dashboardLayout(charts)}
        editing={false}
        saving={false}
        onChange={noop}
        renderChart={(config, fill) => (
          <ChartWidget
            preview
            fill={fill}
            editingLayout={false}
            config={config}
            onEdit={noop}
            onUpdate={noop}
            onDelete={noop}
          />
        )}
      />
    ) : (
      <p className="py-8 text-center text-muted-foreground">{t('chart:noCharts')}</p>
    )
  }
  if (!groups.length) return render()
  const active =
    groups.find((g) => changed.has(g.id)) ??
    groups.find((g) =>
      blob.charts.some((c) => changed.has(c.id) && (c.groupId ?? groups[0]!.id) === g.id),
    )
  return (
    <Tabs defaultValue={active?.id ?? groups[0]!.id} className="min-w-0">
      <div className="overflow-x-auto">
        <TabsList>
          {groups.map((g) => (
            <TabsTrigger key={g.id} value={g.id}>
              {g.name}
            </TabsTrigger>
          ))}
        </TabsList>
      </div>
      {groups.map((g) => (
        <TabsContent key={g.id} value={g.id}>
          {render(g.id)}
        </TabsContent>
      ))}
    </Tabs>
  )
}

const ignored = new Set(['createdAt', 'updatedAt', 'id'])
const fieldLabels: Record<string, string> = {
  name: 'chart:groupName',
  title: 'chart:title',
  order: 'chart:order',
  groupId: 'chart:moveGroup',
  resource: 'chart:resource',
  visualisation: 'dashboard:vis',
  metric: 'chart:metric',
  step: 'chart:step',
  field: 'chart:aggregateField',
  dateField: 'dashboard:builder.dateField',
  groupBy: 'dashboard:builder.secondaryGroupBy',
  topN: 'dashboard:builder.topN',
  width: 'dashboard:builder.width',
  timeRange: 'dashboard:builder.range',
  filters: 'dashboard:builder.filters',
  format: 'dashboard:builder.format',
  transform: 'dashboard:builder.transform',
  refreshSeconds: 'dashboard:refresh',
  missingValues: 'dashboard:missing',
  thresholds: 'dashboard:thresholds',
  series: 'dashboard:builder.color',
  comparePrevious: 'dashboard:builder.comparePrevious',
}
function changes(before: (ChartDef | ChartGroup)[], after: (ChartDef | ChartGroup)[]) {
  const left = new Map(before.map((c) => [c.id, c]))
  const right = new Map(after.map((c) => [c.id, c]))
  return [...new Set([...left.keys(), ...right.keys()])].flatMap((id) => {
    const a = left.get(id),
      b = right.get(id)
    const fields = diffSnapshots(a ?? {}, b ?? {}, ignored)
    const entry = b ?? a!
    if (!fields.length) return []
    const kind: 'added' | 'removed' | 'changed' = !a ? 'added' : !b ? 'removed' : 'changed'
    return [
      {
        id,
        fields,
        group: 'name' in entry,
        title: 'name' in entry ? entry.name : entry.title,
        kind,
      },
    ]
  })
}

const ReviewContext = React.createContext<{ review: AiDashboardReview; busy: boolean } | null>(null)

const reviewComponent = createBinderlessComponentImplementation(
  {
    name: 'DashboardReview',
    schema: CommonSchemas.Checkable.pick({}).extend({
      status: CommonSchemas.DynamicString,
      apply: CommonSchemas.Action.optional(),
      discard: CommonSchemas.Action.optional(),
      undo: CommonSchemas.Action.optional(),
    }),
  },
  function ReviewCard({ context }) {
    const props = context.componentModel.properties
    const { t } = useI18n()
    const { review, busy } = React.useContext(ReviewContext)!
    const { before, after } = review
    const items = [...changes(before.groups, after.groups), ...changes(before.charts, after.charts)]
    const changed = new Set(items.map((item) => item.id))
    const labels = {
      added: t('diff:added'),
      removed: t('diff:removed'),
      changed: t('diff:changed'),
      before: t('diff:before'),
      after: t('diff:after'),
      noChanges: t('diff:noChanges'),
    }
    return (
      <div className="mt-3 flex min-w-0 flex-col gap-3 border-t border-border pt-3">
        <div className="flex items-center gap-2 font-medium">
          <LayoutDashboard className="size-4" />
          {t('aiAssistant:review.title')}
        </div>
        <p role="status" className="text-sm text-muted-foreground">
          {t('aiAssistant:review.' + props.status)}
        </p>
        <div className="flex max-h-64 flex-col gap-2 overflow-auto">
          {items.map(({ id, fields, group, title, kind }) => {
            const Icon = group ? Layers : ChartColumn
            return (
              <details key={id} className="group min-w-0">
                <summary className="flex cursor-pointer items-center gap-2">
                  <Icon
                    className="size-4 shrink-0"
                    aria-label={group ? t('chart:moveGroup') : t('chart:chartType')}
                  />
                  <span className="min-w-0 flex-1 break-words">{title || t('chart:untitled')}</span>
                  <Badge variant={kind === 'removed' ? 'destructive' : 'secondary'}>
                    {labels[kind]}
                  </Badge>
                  <ChevronRight
                    aria-hidden
                    className="size-4 shrink-0 text-muted-foreground group-open:rotate-90"
                  />
                </summary>
                <div className="my-2 overflow-auto">
                  <DiffView
                    fields={fields.map((field) => ({
                      ...field,
                      label: fieldLabels[field.path] ? t(fieldLabels[field.path]!) : undefined,
                    }))}
                    labels={labels}
                  />
                </div>
              </details>
            )
          })}
        </div>
        <div className="flex flex-wrap gap-2">
          <Dialog>
            <DialogTrigger asChild>
              <Button size="sm" variant="outline" className="w-full sm:w-auto">
                <Eye data-icon="inline-start" />
                {t('common:preview')}
              </Button>
            </DialogTrigger>
            <DialogContent
              className="max-w-[96vw] grid-cols-1 p-4 sm:max-w-6xl sm:p-6"
              labels={{ close: t('common:close') }}
            >
              <DialogHeader className="pr-6">
                <DialogTitle>{t('aiAssistant:review.title')}</DialogTitle>
                <DialogDescription>{t('aiAssistant:review.' + props.status)}</DialogDescription>
              </DialogHeader>
              <Tabs defaultValue="after" className="min-w-0">
                <TabsList>
                  <TabsTrigger value="before">{labels.before}</TabsTrigger>
                  <TabsTrigger value="after">{labels.after}</TabsTrigger>
                </TabsList>
                <TabsContent value="before">
                  <Board blob={before} changed={changed} />
                </TabsContent>
                <TabsContent value="after">
                  <Board blob={after} changed={changed} />
                </TabsContent>
              </Tabs>
            </DialogContent>
          </Dialog>
          {props.discard && (
            <Button
              size="sm"
              variant="outline"
              className="flex-1 sm:flex-none"
              disabled={busy}
              onClick={() => void context.dispatchAction(props.discard)}
            >
              <X data-icon="inline-start" />
              {t('aiAssistant:review.discard')}
            </Button>
          )}
          {props.apply && (
            <Button
              size="sm"
              className="flex-1 sm:flex-none"
              disabled={busy}
              onClick={() => void context.dispatchAction(props.apply)}
            >
              <Check data-icon="inline-start" />
              {t('common:apply')}
            </Button>
          )}
          {props.undo && (
            <Button
              size="sm"
              className="flex-1 sm:flex-none"
              disabled={busy}
              onClick={() => void context.dispatchAction(props.undo)}
            >
              <Undo2 data-icon="inline-start" />
              {t('aiAssistant:review.undo')}
            </Button>
          )}
          {busy && <Spinner />}
        </div>
      </div>
    )
  },
)

const catalog = new Catalog(
  'https://modern-admin.dev/a2ui/dashboard/v1.json',
  '1.0',
  [reviewComponent],
  [],
)
function renderReview(
  review: AiDashboardReview,
  taskId: string,
  decide: (name: DashboardReviewAction) => void,
) {
  const processor = new MessageProcessor([catalog], ({ name, surfaceId, sourceComponentId }) => {
    if (
      surfaceId === taskId &&
      sourceComponentId === 'root' &&
      (name === 'apply' || name === 'discard' || name === 'undo')
    )
      decide(name)
  })
  const errors = processor.processMessagesWithErrors(review.messages)
  const surface = errors.length ? undefined : processor.model.surfacesMap.get(taskId)
  return { processor, surface, review }
}

export default function DashboardReview({ taskId }: { taskId: string }) {
  const client = useAdminClient()
  const cache = useQueryClient()
  const { t } = useI18n()
  const queryKey = ['modern-admin', 'ai-assistant', 'review', taskId]
  const { data, isError } = useQuery({
    queryKey,
    queryFn: () => client.reviewAssistantDashboard(taskId),
    retry: false,
    gcTime: 0,
  })
  const { mutate, isPending, error } = useMutation({
    mutationFn: (action: DashboardReviewAction) => client.reviewAssistantDashboard(taskId, action),
    onMutate: () => cache.cancelQueries({ queryKey }),
    onSuccess: (result, action) => {
      cache.setQueryData(queryKey, result)
      if (action !== 'discard') emitDashboardReload()
      void cache.invalidateQueries({
        queryKey: ['modern-admin', 'ai-assistant', 'review'],
        predicate: (q) => q.queryKey[3] !== taskId,
      })
    },
    onError: () => {
      void cache.invalidateQueries({ queryKey })
    },
  })
  const [view, setView] = React.useState<ReturnType<typeof renderReview>>()
  React.useEffect(() => {
    if (!data) return
    const next = renderReview(data, taskId, mutate)
    setView(next)
    return () => next.processor.dispose()
  }, [taskId, data, mutate])
  if (isError || (view && view.review === data && !view.surface))
    return (
      <Alert variant="destructive">
        <AlertDescription>{t('audit:loadDiffError')}</AlertDescription>
      </Alert>
    )
  if (!data || !view?.surface || view.review !== data) return <Spinner />
  return (
    <ReviewContext.Provider value={{ review: data, busy: isPending }}>
      <A2uiSurface surface={view.surface} />
      {error &&
        !(error instanceof AdminApiError && error.status === 409 && data.status !== 'pending') && (
          <Alert variant="destructive">
            <AlertDescription>{t('errors:server')}</AlertDescription>
          </Alert>
        )}
    </ReviewContext.Provider>
  )
}
