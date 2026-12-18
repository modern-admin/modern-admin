import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { RotateCcw, Trash2 } from 'lucide-react'
import {
  Alert,
  AlertDescription,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Empty,
  EmptyHeader,
  EmptyTitle,
  Skeleton,
} from '@modern-admin/ui'
import { confirmGuard } from '../action-guard.js'
import { useDialogs } from '../dialogs.js'
import { useInvokeRecordAction } from '../hooks.js'
import { useI18n } from '../i18n.js'
import { useNotify } from '../notify.js'
import { useAdminClient } from '../provider.js'
import type { ListResponse, ResourceJSON } from '../types.js'

export function RecycleBinDialog({ resource }: { resource: ResourceJSON }) {
  const { t } = useI18n()
  const client = useAdminClient()
  const notify = useNotify()
  const dialogs = useDialogs()
  const restore = useInvokeRecordAction(resource.id)
  const [open, setOpen] = useState(false)
  const [page, setPage] = useState(1)
  const restoreAction = resource.actions.find((action) => action.name === 'restore')
  const trash = useQuery({
    queryKey: ['modern-admin', resource.id, 'trash', page],
    enabled: open,
    queryFn: async () =>
      (await client.fetchResourceAction(resource.id, 'trash', {
        page: String(page),
        perPage: '20',
      })) as unknown as ListResponse,
  })
  const total = trash.data?.meta.total ?? 0

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <Trash2 data-icon="inline-start" />
          {t('record:recycleBin')}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto" labels={{ close: t('common:close') }}>
        <DialogHeader>
          <DialogTitle>{t('record:recycleBin')}</DialogTitle>
          <DialogDescription>{resource.name}</DialogDescription>
        </DialogHeader>
        {trash.isPending ? (
          <Skeleton className="h-20" />
        ) : trash.isError ? (
          <Alert variant="destructive">
            <AlertDescription>{t('record:trashLoadFailed')}</AlertDescription>
          </Alert>
        ) : !trash.data.records.length ? (
          <Empty>
            <EmptyHeader>
              <EmptyTitle>{t('record:trashEmpty')}</EmptyTitle>
            </EmptyHeader>
          </Empty>
        ) : (
          <ul className="flex flex-col gap-2">
            {trash.data.records.map((record) => (
              <li key={record.id} className="flex items-center justify-between gap-2">
                <span className="truncate" title={record.title || record.id}>
                  {record.title || record.id}
                </span>
                {restoreAction && record.recordActions?.includes('restore') && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={restore.isPending}
                    onClick={async () => {
                      if (!(await confirmGuard(restoreAction, dialogs))) return
                      try {
                        await restore.mutateAsync({ recordId: record.id, actionName: 'restore' })
                        notify.success({ key: 'record:restored' })
                        if (page > 1 && trash.data.records.length === 1) setPage(page - 1)
                        else await trash.refetch()
                      } catch {
                        notify.error({ key: 'toast:saveFailed' })
                      }
                    }}
                  >
                    <RotateCcw data-icon="inline-start" />
                    {t('record:restore')}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
        {(page > 1 || total > 20) && (
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page === 1}
              onClick={() => setPage(page - 1)}
            >
              {t('common:previous')}
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page * 20 >= total}
              onClick={() => setPage(page + 1)}
            >
              {t('common:next')}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
