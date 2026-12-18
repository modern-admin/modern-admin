import * as React from 'react'
import { useQuery } from '@tanstack/react-query'
import { Badge, Button, DialogFooter, Progress } from '@modern-admin/ui'
import { Download, FileJson, FileSpreadsheet, RotateCcw, X } from 'lucide-react'
import type { DataExportFormat, DataExportJob } from '@modern-admin/core'
import { downloadBlob, exportFilename } from '../export.js'
import { useI18n } from '../i18n.js'
import { useAdminClient } from '../provider.js'
import { WorkflowDialogHeader } from './workflow-dialog-header.js'
import { ExportFormatButtons } from './export-format-buttons.js'
import type { ExportDialogProps } from './export-dialog.js'

export function BackgroundExportDialog({
  resourceId,
  resourceLabel,
  properties,
  query,
  onClose,
}: ExportDialogProps): React.ReactElement {
  const client = useAdminClient()
  const { t, locale } = useI18n()
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState(false)
  const exports = useQuery({
    gcTime: 0,
    queryKey: ['modern-admin', 'data-exports', resourceId],
    queryFn: () => client.listExports!(resourceId),
    refetchInterval: (query) => (query.state.data?.jobs.some(isPending) ? 1000 : false),
    refetchOnMount: 'always',
  })

  async function act(action: () => Promise<unknown>) {
    setBusy(true)
    setError(false)
    try {
      await action()
      await exports.refetch()
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }

  function start(format: DataExportFormat) {
    return act(() =>
      client.startExport!(resourceId, {
        format,
        columns: properties.map((p) => p.path),
        query: { filters: query?.filters, sortBy: query?.sortBy, direction: query?.direction },
      }),
    )
  }

  return (
    <>
      <WorkflowDialogHeader icon={Download} title={t('export:title')}>
        {t('transfer:backgroundHint', { resource: resourceLabel })}
      </WorkflowDialogHeader>
      <ExportFormatButtons
        disabled={busy || properties.length === 0}
        onSelect={(format) => void start(format)}
      />
      {(error || exports.isError) && (
        <p role="alert" className="text-sm text-destructive">
          {t('export:exportFailed')}
        </p>
      )}
      {!!exports.data?.jobs.length && (
        <section className="flex min-w-0 flex-col gap-2.5 border-t border-border pt-3">
          <h3 className="text-sm font-semibold">{t('transfer:recentExports')}</h3>
          <ul
            className="max-h-80 divide-y divide-border overflow-auto rounded-lg border border-border"
            aria-label={t('transfer:recentExports')}
          >
            {exports.data.jobs.map((job) => (
              <li key={job.id} className="flex min-w-0 flex-col gap-2 bg-card p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                    {job.format === 'csv' ? (
                      <FileSpreadsheet className="size-4" aria-hidden="true" />
                    ) : (
                      <FileJson className="size-4" aria-hidden="true" />
                    )}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col text-sm font-medium">
                    {job.format.toUpperCase()}
                    <span className="text-xs font-normal text-muted-foreground">
                      {new Date(job.createdAt).toLocaleString(locale)}
                    </span>
                  </span>
                  <Badge variant={job.status === 'failed' ? 'destructive' : 'secondary'}>
                    {t(`transfer:job.${job.status}`)}
                  </Badge>
                </div>
                {job.status === 'running' && job.total > 0 && (
                  <>
                    <Progress
                      value={Math.min(100, (100 * job.loaded) / job.total)}
                      aria-label={t('transfer:job.running')}
                    />
                    <p className="text-xs text-muted-foreground">
                      {t('export:progress', { loaded: job.loaded, total: job.total })}
                    </p>
                  </>
                )}
                {job.error && (
                  <p className="text-sm text-muted-foreground">{t(`transfer:${job.error}`)}</p>
                )}
                {job.expiresAt && job.status === 'completed' && (
                  <p className="text-xs text-muted-foreground">
                    {t('transfer:expiresAt', {
                      date: new Date(job.expiresAt).toLocaleString(locale),
                    })}
                  </p>
                )}
                <div className="flex flex-wrap justify-end gap-2">
                  {isPending(job) && client.cancelExport && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={busy}
                      onClick={() => void act(() => client.cancelExport!(resourceId, job.id))}
                    >
                      <X data-icon="inline-start" />
                      {t('common:cancel')}
                    </Button>
                  )}
                  {(job.status === 'failed' || job.status === 'cancelled') &&
                    client.retryExport && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={busy}
                        onClick={() => void act(() => client.retryExport!(resourceId, job.id))}
                      >
                        <RotateCcw data-icon="inline-start" />
                        {t('transfer:retry')}
                      </Button>
                    )}
                  {job.status === 'completed' && client.downloadExport && (
                    <Button
                      type="button"
                      size="sm"
                      disabled={busy}
                      onClick={() =>
                        void act(async () => {
                          const blob = await client.downloadExport!(resourceId, job.id)
                          downloadBlob(
                            exportFilename(
                              resourceId.replace(/[^\w-]/g, '_'),
                              job.format,
                              new Date(job.createdAt),
                            ),
                            blob,
                          )
                        })
                      }
                    >
                      <Download data-icon="inline-start" />
                      {t('transfer:download', { format: job.format.toUpperCase() })}
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      <DialogFooter className="border-t border-border pt-3">
        <Button type="button" variant="ghost" onClick={onClose}>
          {t('common:close')}
        </Button>
      </DialogFooter>
    </>
  )
}

function isPending(job: DataExportJob) {
  return job.status === 'queued' || job.status === 'running'
}
