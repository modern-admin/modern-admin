// Export dialog: lets the user download all records matching the current
// list filters/sorting as CSV or JSON. Rendered inside a generic <Dialog>
// via useDialogs().open() — the parent passes resourceId + visible
// properties + the active ListQuery.

import * as React from 'react'
import { Button, DialogFooter } from '@modern-admin/ui'
import { Download, X } from 'lucide-react'
import { WorkflowDialogHeader } from './workflow-dialog-header.js'
import { ExportFormatButtons } from './export-format-buttons.js'
import { BackgroundExportDialog } from './background-export-dialog.js'
import { useAdminClient } from '../provider.js'
import { useI18n } from '../i18n.js'
import { useNotify } from '../notify.js'
import {
  downloadText,
  exportFilename,
  fetchAllRecords,
  recordsToCsv,
  recordsToJson,
  type ExportFormat,
} from '../export.js'
import type { ListQuery, PropertyJSON } from '../types.js'

export interface ExportDialogProps {
  resourceId: string
  resourceLabel: string
  properties: PropertyJSON[]
  query: ListQuery | undefined
  onClose(): void
  background?: boolean
}

export function ExportDialog(props: ExportDialogProps): React.ReactElement {
  const client = useAdminClient()
  return props.background && client.listExports && client.startExport ? (
    <BackgroundExportDialog {...props} />
  ) : (
    <ImmediateExportDialog {...props} />
  )
}

function ImmediateExportDialog({
  resourceId,
  resourceLabel,
  properties,
  query,
  onClose,
}: ExportDialogProps): React.ReactElement {
  const client = useAdminClient()
  const { t } = useI18n()
  const notify = useNotify()
  const [busy, setBusy] = React.useState<ExportFormat | null>(null)
  const [progress, setProgress] = React.useState<{ loaded: number; total: number } | null>(null)
  const abortRef = React.useRef<AbortController | null>(null)

  React.useEffect(() => {
    return () => abortRef.current?.abort()
  }, [])

  const run = async (format: ExportFormat): Promise<void> => {
    if (busy) return
    setBusy(format)
    setProgress({ loaded: 0, total: 0 })
    const ctrl = new AbortController()
    abortRef.current = ctrl
    try {
      const records = await fetchAllRecords(client, resourceId, query, {
        signal: ctrl.signal,
        onProgress: (loaded, total) => setProgress({ loaded, total }),
      })
      const body =
        format === 'csv'
          ? recordsToCsv(records, { properties })
          : recordsToJson(records, { properties })
      const mime = format === 'csv' ? 'text/csv' : 'application/json'
      downloadText(exportFilename(resourceId, format), mime, body)
      notify.success({ key: 'export:exported', params: { count: records.length } })
      onClose()
    } catch (err) {
      if ((err as { name?: string }).name === 'AbortError') return
      notify.error(
        { key: 'export:exportFailed' },
        { description: err instanceof Error ? err.message : String(err) },
      )
    } finally {
      setBusy(null)
      setProgress(null)
      abortRef.current = null
    }
  }

  return (
    <>
      <WorkflowDialogHeader icon={Download} title={t('export:title')}>
        {t('export:description', { resource: resourceLabel })}
      </WorkflowDialogHeader>
      <ExportFormatButtons disabled={Boolean(busy)} onSelect={(format) => void run(format)} />

      {busy && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Download className="size-4 animate-pulse" />
          <span>
            {progress && progress.total > 0
              ? t('export:progress', { loaded: progress.loaded, total: progress.total })
              : t('export:downloading')}
          </span>
        </div>
      )}

      <DialogFooter className="border-t border-border pt-3">
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            abortRef.current?.abort()
            onClose()
          }}
        >
          <X className="size-4" />
          {busy ? t('common:cancel') : t('common:close')}
        </Button>
      </DialogFooter>
    </>
  )
}
