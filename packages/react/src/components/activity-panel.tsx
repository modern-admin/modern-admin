import * as React from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Checkbox,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  Empty,
  EmptyHeader,
  EmptyTitle,
  Progress,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
  Spinner,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@modern-admin/ui'
import { Download, RefreshCw, RotateCcw, X } from 'lucide-react'
import type { ActivityJob, ActivityJobReport, ActivityNotification } from '@modern-admin/core'
import { useAdminClient } from '../provider.js'
import { useActivity } from '../use-activity.js'
import { useFeatures, useResources } from '../hooks.js'
import { useI18n } from '../i18n.js'
import { useDialogs } from '../dialogs.js'
import { downloadBlob, exportFilename } from '../export.js'
import { Link, type ActivityTab } from '../router.js'
import { AnalyticsAlertsPanel } from '../pages/analytics-alerts-panel.js'

function active(job: ActivityJob) {
  return job.status === 'queued' || job.status === 'running'
}

export function ActivityPanel({
  tab: requestedTab,
  jobId,
  select,
}: {
  tab: ActivityTab
  jobId?: string
  select: (tab: ActivityTab, jobId?: string) => void
}) {
  const { t } = useI18n()
  const dialogs = useDialogs()
  const client = useAdminClient()
  const { analyticsAlerts } = useFeatures()
  const tab = requestedTab === 'alerts' && !analyticsAlerts ? 'notifications' : requestedTab
  const activity = useActivity({ refreshOnMount: true, liveJobs: tab === 'jobs' })
  const [unreadOnly, setUnreadOnly] = React.useState(false)
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState(false)
  const notifications = activity.data?.notifications ?? []
  const unread = notifications.filter((item) => !item.read)
  const recentJobs = activity.data?.jobs ?? []
  const selectedJob = jobId
    ? (recentJobs.find((job) => job.id === jobId) ??
      notifications.flatMap((item) =>
        item.kind === 'job' && item.job.id === jobId ? [item.job] : [],
      )[0])
    : undefined
  const jobs = jobId ? (selectedJob ? [selectedJob] : []) : recentJobs

  async function act(action: () => Promise<unknown>) {
    setBusy(true)
    setError(false)
    try {
      await action()
      await activity.refetch()
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }

  function mark(items: ActivityNotification[]) {
    return act(() => client.markActivityRead!(items.map(({ id, at }) => ({ id, at }))))
  }

  async function cancel(job: ActivityJob) {
    if (
      !(await dialogs.confirm({
        title: t('activity:cancelJob'),
        description: t('activity:cancelHint'),
      }))
    )
      return
    await act(async () => {
      if (job.kind === 'export') await client.cancelExport!(job.resourceId, job.id)
      else if (job.kind === 'bulkEdit') await client.bulkEdit!.cancel(job.resourceId, job.id)
      else if (job.kind === 'media') await client.cancelMediaGenerationTask(job.id)
    })
  }

  function retry(job: ActivityJob) {
    return act(async () => {
      if (job.kind === 'export') await client.retryExport!(job.resourceId, job.id)
      if (job.kind === 'bulkEdit') await client.bulkEdit!.retry(job.resourceId, job.id)
      if (jobId) select('jobs')
    })
  }

  return (
    <SheetContent
      side="right"
      hideCloseButton
      aria-describedby={undefined}
      className="flex h-dvh w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-lg"
    >
      <SheetHeader className="flex-row items-center gap-1 px-4 py-3 text-start sm:px-5">
        <SheetTitle className="me-auto">{t('activity:title')}</SheetTitle>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={t('common:refresh')}
          disabled={activity.isFetching}
          onClick={() => void activity.refetch()}
        >
          <RefreshCw />
        </Button>
        <SheetClose asChild>
          <Button type="button" variant="ghost" size="icon" aria-label={t('common:close')}>
            <X />
          </Button>
        </SheetClose>
      </SheetHeader>
      <Tabs
        value={tab}
        onValueChange={(value) => select(value as ActivityTab)}
        className="flex min-h-0 flex-1 flex-col"
      >
        <TabsList className="shrink-0 px-3 sm:px-4" aria-label={t('activity:title')}>
          <TabsTrigger value="notifications">{t('activity:notifications')}</TabsTrigger>
          <TabsTrigger value="jobs">{t('activity:jobs')}</TabsTrigger>
          {analyticsAlerts && <TabsTrigger value="alerts">{t('activity:alerts')}</TabsTrigger>}
        </TabsList>
        <div
          key={jobId ?? tab}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4 sm:px-5"
        >
          {(error || activity.isError || activity.data?.partial) && (
            <Alert variant="destructive" className="mt-3">
              <AlertDescription>
                {t(error ? 'activity:operationError' : 'activity:loadError')}
              </AlertDescription>
            </Alert>
          )}
          <TabsContent value="notifications" className="flex flex-col gap-3">
            {activity.isPending ? (
              <Spinner aria-label={t('common:loading')} />
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={unreadOnly}
                      onCheckedChange={(checked) => setUnreadOnly(checked === true)}
                    />
                    {t('activity:unreadOnly')}
                  </label>
                  {activity.data?.canMarkRead && client.markActivityRead && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busy || !unread.length}
                      onClick={() => void mark(unread)}
                    >
                      {t('activity:markAllRead')}
                    </Button>
                  )}
                </div>
                {(unreadOnly ? unread : notifications).map((item) => (
                  <NotificationItem
                    key={item.id}
                    item={item}
                    openJob={(id) => select('jobs', id)}
                    markRead={
                      activity.data?.canMarkRead && client.markActivityRead
                        ? () => void mark([item])
                        : undefined
                    }
                    busy={busy}
                  />
                ))}
                {!(unreadOnly ? unread : notifications).length && (
                  <ActivityEmpty>{t('activity:noNotifications')}</ActivityEmpty>
                )}
              </>
            )}
          </TabsContent>
          <TabsContent value="jobs" className="flex flex-col gap-3">
            {jobId && (
              <Button
                type="button"
                className="self-start"
                variant="outline"
                onClick={() => select('jobs')}
              >
                {t('activity:allJobs')}
              </Button>
            )}
            {activity.isPending ? (
              <Spinner aria-label={t('common:loading')} />
            ) : jobs.length ? (
              jobs.map((job) => (
                <JobItem
                  key={job.id}
                  job={job}
                  busy={busy}
                  cancel={() => void cancel(job)}
                  retry={() => void retry(job)}
                  download={(format, id, resourceId, at) =>
                    void act(async () => {
                      const blob = await client.downloadExport!(resourceId, id)
                      downloadBlob(exportFilename(resourceId, format, new Date(at)), blob)
                    })
                  }
                />
              ))
            ) : (
              <ActivityEmpty>{t('activity:noJobs')}</ActivityEmpty>
            )}
          </TabsContent>
          {analyticsAlerts && (
            <TabsContent value="alerts">
              <AnalyticsAlertsPanel />
            </TabsContent>
          )}
        </div>
      </Tabs>
    </SheetContent>
  )
}

function ActivityEmpty({ children }: { children: React.ReactNode }) {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyTitle>{children}</EmptyTitle>
      </EmptyHeader>
    </Empty>
  )
}

function useActivityLabels() {
  const { t, locale } = useI18n()
  const resources = useResources()
  const resourceName = (id?: string) =>
    resources.find((resource) => resource.id === id)?.name ?? id ?? ''
  const jobName = (job: ActivityJob) => {
    const name = t(`activity:kind.${job.kind}`)
    const resource = resourceName(job.resourceId)
    return resource ? `${name} · ${resource}` : name
  }
  return { t, jobName, resourceName, date: (at: number) => new Date(at).toLocaleString(locale) }
}

function NotificationItem({
  item,
  openJob,
  markRead,
  busy,
}: {
  item: ActivityNotification
  openJob: (id: string) => void
  markRead?: () => void
  busy: boolean
}) {
  const { t, jobName, resourceName, date } = useActivityLabels()
  return (
    <Card>
      <CardHeader className="sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-base wrap-anywhere">
            {item.kind === 'job'
              ? jobName(item.job)
              : item.metric.title || resourceName(item.metric.resourceId)}
          </CardTitle>
          {!item.read && <Badge>{t('activity:unread')}</Badge>}
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-2 text-sm sm:p-4">
        <p className="text-sm text-muted-foreground">{date(item.at)}</p>
        <p>
          {item.kind === 'job'
            ? t(`transfer:job.${item.job.status}`)
            : t(`activity:${item.kind}`, {
                value: item.value,
                threshold: item.threshold,
              })}
        </p>
        <div className="flex flex-wrap gap-2">
          {item.kind === 'job' && (
            <Button asChild size="sm" variant="outline">
              <Link
                to={{ name: 'activity', tab: 'jobs', jobId: item.job.id }}
                onClick={(event) => {
                  if (
                    event.button ||
                    event.metaKey ||
                    event.ctrlKey ||
                    event.shiftKey ||
                    event.altKey
                  )
                    return
                  event.preventDefault()
                  openJob(item.job.id)
                }}
              >
                {t('activity:openJob')}
              </Link>
            </Button>
          )}
          {item.kind !== 'job' && item.filters && (
            <Button asChild size="sm" variant="outline">
              <Link
                to={{
                  name: 'list',
                  resourceId: item.metric.resourceId,
                  query: { filters: item.filters },
                }}
              >
                {t('activity:openRecords')}
              </Link>
            </Button>
          )}
          {!item.read && markRead && (
            <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={markRead}>
              {t('activity:markRead')}
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  )
}

function JobItem({
  job,
  busy,
  cancel,
  retry,
  download,
}: {
  job: ActivityJob
  busy: boolean
  cancel: () => void
  retry: () => void
  download: (format: 'csv' | 'json', id: string, resourceId: string, at: number) => void
}) {
  const { t, jobName, date } = useActivityLabels()
  const client = useAdminClient()
  const [report, setReport] = React.useState(false)
  const cancellable =
    active(job) &&
    (job.kind === 'export'
      ? client.cancelExport
      : job.kind === 'bulkEdit'
        ? client.bulkEdit
        : job.kind === 'media')
  const retryable =
    (job.status === 'failed' || job.status === 'cancelled') &&
    (job.kind === 'export' ? client.retryExport : job.kind === 'bulkEdit' && client.bulkEdit)
  const progress =
    job.kind === 'export'
      ? job.total > 0
        ? (100 * job.loaded) / job.total
        : null
      : job.kind === 'bulkEdit'
        ? job.total > 0
          ? (100 * job.processed) / job.total
          : null
        : job.progress
  const status =
    job.status === 'cancelling' ? t('bulkEdit:cancelling') : t(`transfer:job.${job.status}`)
  return (
    <Card>
      <CardHeader className="sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-base wrap-anywhere">{jobName(job)}</CardTitle>
          <Badge variant={job.status === 'failed' ? 'destructive' : 'secondary'}>{status}</Badge>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-2 sm:p-4">
        <p className="text-sm text-muted-foreground">
          {date(job.createdAt)} · <span className="break-all font-mono">{job.id}</span>
        </p>
        {active(job) && progress !== null && (
          <Progress aria-label={status} value={Math.min(100, progress)} />
        )}
        {job.kind === 'export' && (
          <>
            <p className="text-sm">
              {t('export:progress', { loaded: job.loaded, total: job.total })}
            </p>
            {job.error && <p className="text-sm">{t(`transfer:${job.error}`)}</p>}
            {job.expiresAt && job.status === 'completed' && (
              <p className="text-sm">{t('transfer:expiresAt', { date: date(job.expiresAt) })}</p>
            )}
          </>
        )}
        {job.kind === 'bulkEdit' && (
          <>
            <p className="text-sm">{t('bulkEdit:progress', { ...job })}</p>
            {job.error && (
              <p className="text-sm">
                {t(job.error === 'bulkFailed' ? 'bulkEdit:error' : `activity:${job.error}`)}
              </p>
            )}
          </>
        )}
        <div className="flex flex-wrap gap-2">
          {cancellable && (
            <Button type="button" variant="outline" size="sm" disabled={busy} onClick={cancel}>
              <X data-icon="inline-start" />
              {t('activity:cancelJob')}
            </Button>
          )}
          {retryable && (
            <Button type="button" variant="outline" size="sm" disabled={busy} onClick={retry}>
              <RotateCcw data-icon="inline-start" />
              {t(job.kind === 'bulkEdit' ? 'bulkEdit:resume' : 'transfer:retry')}
            </Button>
          )}
          {job.kind === 'export' &&
            job.status === 'completed' &&
            (job.expiresAt ?? 0) > Date.now() &&
            client.downloadExport && (
              <Button
                type="button"
                size="sm"
                disabled={busy}
                onClick={() => download(job.format, job.id, job.resourceId, job.createdAt)}
              >
                <Download data-icon="inline-start" />
                {t('activity:download')}
              </Button>
            )}
          {job.kind === 'bulkEdit' &&
            !active(job) &&
            job.status !== 'cancelling' &&
            client.bulkEdit && (
              <Button type="button" variant="outline" size="sm" onClick={() => setReport(true)}>
                {t('activity:report')}
              </Button>
            )}
          {(job.kind === 'media' || job.kind === 'assistant') && job.resourceId && job.recordId && (
            <Button asChild size="sm" variant="outline">
              <Link to={{ name: 'show', resourceId: job.resourceId, recordId: job.recordId }}>
                {t('activity:openRecord')}
              </Link>
            </Button>
          )}
        </div>
      </CardContent>
      {report && job.kind === 'bulkEdit' && <JobReport job={job} close={() => setReport(false)} />}
    </Card>
  )
}

function JobReport({
  job,
  close,
}: {
  job: Extract<ActivityJob, { kind: 'bulkEdit' }>
  close: () => void
}) {
  const { t } = useI18n()
  const client = useAdminClient()
  const report = useQuery<ActivityJobReport>({
    queryKey: ['modern-admin', 'activity-report', job.resourceId, job.id, job.attempt],
    queryFn: () => client.bulkEdit!.report(job.resourceId, job.id),
    gcTime: 0,
    retry: false,
  })
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <DialogContent aria-describedby={undefined} labels={{ close: t('common:close') }}>
        <DialogHeader>
          <DialogTitle>{t('activity:report')}</DialogTitle>
        </DialogHeader>
        {report.isPending && <Spinner aria-label={t('common:loading')} />}
        {report.isError && <p role="alert">{t('activity:loadError')}</p>}
        <ul className="flex max-h-[60dvh] flex-col gap-2 overflow-auto text-sm">
          {report.data?.rows.map((row) => (
            <li key={row.id} className="flex flex-wrap justify-between gap-2">
              <span className="break-all font-mono">{row.id}</span>
              <span>{t(`bulkEdit:outcome.${row.outcome}`)}</span>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  )
}
