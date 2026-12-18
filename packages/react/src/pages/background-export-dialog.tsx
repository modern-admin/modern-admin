import * as React from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Badge,
  Button,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Progress,
} from '@modern-admin/ui'
import { Download, FileJson, FileSpreadsheet, RotateCcw, X } from 'lucide-react'
import type { DataExportFormat, DataExportJob } from '@modern-admin/core'
import { downloadBlob, exportFilename } from '../export.js'
import { useI18n } from '../i18n.js'
import { useAdminClient } from '../provider.js'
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
      <DialogHeader>
        <DialogTitle>{t('export:title')}</DialogTitle>
        <DialogDescription>
          {t('transfer:backgroundHint', { resource: resourceLabel })}
        </DialogDescription>
      </DialogHeader>
      <div className="grid gap-2 sm:grid-cols-2">
        <Button
          type="button"
          variant="outline"
          disabled={busy || properties.length === 0}
          onClick={() => void start('csv')}
        >
          <FileSpreadsheet data-icon="inline-start" /> CSV
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={busy || properties.length === 0}
          onClick={() => void start('json')}
        >
          <FileJson data-icon="inline-start" /> JSON
        </Button>
      </div>
      {(error || exports.isError) && (
        <p role="alert" className="text-sm text-destructive">
          {t('export:exportFailed')}
        </p>
      )}
      <ul
        className="flex max-h-80 flex-col gap-2 overflow-auto"
        aria-label={t('transfer:recentExports')}
      >
        {exports.data?.jobs.map((job) => (
          <li key={job.id} className="flex flex-col gap-2 rounded-md border border-border p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-medium">
                {job.format.toUpperCase()} · {new Date(job.createdAt).toLocaleString(locale)}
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
                {t('transfer:expiresAt', { date: new Date(job.expiresAt).toLocaleString(locale) })}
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
              {(job.status === 'failed' || job.status === 'cancelled') && client.retryExport && (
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
      <DialogFooter>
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
