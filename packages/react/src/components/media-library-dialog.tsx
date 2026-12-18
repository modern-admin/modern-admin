import { useId, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Input,
  Skeleton,
  Spinner,
} from '@modern-admin/ui'
import { FileIcon, Images, Upload } from 'lucide-react'
import type { MediaLibraryClient, MediaLibraryTarget, UploadedFileInfo } from '../client.js'
import { useCurrentUser } from '../hooks.js'
import { useI18n } from '../i18n.js'

interface LibraryProps {
  api: MediaLibraryClient
  target: MediaLibraryTarget
  selectedKeys: string[]
  accept?: string
  disabled?: boolean
  onSelect(file: UploadedFileInfo): void
}

export function MediaLibraryDialog(props: LibraryProps) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="mt-2"
          disabled={props.disabled}
        >
          <Images data-icon="inline-start" />
          {t('mediaLibrary:title')}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl" labels={{ close: t('common:close') }}>
        <DialogHeader>
          <DialogTitle>{t('mediaLibrary:title')}</DialogTitle>
          <DialogDescription>{t('mediaLibrary:description')}</DialogDescription>
        </DialogHeader>
        {open && (
          <MediaLibraryBrowser
            {...props}
            onSelect={(file) => {
              props.onSelect(file)
              setOpen(false)
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function MediaLibraryBrowser({ api, target, accept, selectedKeys, onSelect }: LibraryProps) {
  const { t } = useI18n()
  const { user } = useCurrentUser()
  const uploadInput = useRef<HTMLInputElement>(null)
  const [search, setSearch] = useState('')
  const [pages, setPages] = useState<string[]>([])
  const pageKey = ['modern-admin', 'media-library', user?.id, target]
  const queryClient = useQueryClient()
  const assets = useQuery({
    queryKey: [...pageKey, search, pages.at(-1)],
    queryFn: ({ signal }) => api.list(target, search, pages.at(-1), signal),
    retry: false,
  })
  const upload = useMutation({
    mutationFn: (file: File) => api.upload(target, file),
    onSuccess: async () => {
      setSearch('')
      setPages([])
      await queryClient.invalidateQueries({ queryKey: ['modern-admin', 'media-library'] })
    },
  })

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          aria-label={t('mediaLibrary:search')}
          placeholder={t('mediaLibrary:search')}
          value={search}
          maxLength={255}
          className="min-w-32 flex-1"
          onChange={(event) => {
            setPages([])
            setSearch(event.currentTarget.value)
          }}
        />
        <Input
          type="file"
          accept={accept}
          hidden
          ref={uploadInput}
          onChange={(event) => {
            const file = event.currentTarget.files?.[0]
            event.currentTarget.value = ''
            if (file) upload.mutate(file)
          }}
        />
        <Button
          type="button"
          disabled={upload.isPending}
          onClick={() => uploadInput.current?.click()}
        >
          {upload.isPending ? (
            <Spinner data-icon="inline-start" />
          ) : (
            <Upload data-icon="inline-start" />
          )}
          {t(upload.isPending ? 'common:uploading' : 'mediaLibrary:upload')}
        </Button>
      </div>
      {upload.isError && (
        <p role="alert" className="text-sm text-destructive">
          {t('common:uploadFailed')}
        </p>
      )}
      {assets.isPending && (
        <Skeleton role="status" aria-label={t('common:loading')} className="h-24" />
      )}
      {assets.isError && (
        <div className="flex flex-wrap items-center gap-2">
          <p role="alert" className="text-sm text-destructive">
            {t('mediaLibrary:loadError')}
          </p>
          <Button type="button" variant="ghost" size="sm" onClick={() => void assets.refetch()}>
            {t('mediaLibrary:retry')}
          </Button>
        </div>
      )}
      {assets.isSuccess && assets.data.files.length === 0 && (
        <p role="status" className="text-sm text-muted-foreground">
          {t('mediaLibrary:empty')}
        </p>
      )}
      <ul className="grid gap-2 sm:grid-cols-2">
        {assets.data?.files.map((file) => (
          <MediaLibraryItem
            key={file.key}
            file={file}
            selected={selectedKeys.includes(file.key)}
            onSelect={onSelect}
            loadUsage={(signal) => api.usage(target, file.key, signal)}
          />
        ))}
      </ul>
      {(pages.length > 0 || assets.data?.next) && (
        <div className="flex justify-between gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!pages.length}
            onClick={() => setPages((current) => current.slice(0, -1))}
          >
            {t('common:previous')}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!assets.data?.next}
            onClick={() => {
              const next = assets.data?.next
              if (next) setPages((current) => [...current, next])
            }}
          >
            {t('common:next')}
          </Button>
        </div>
      )}
    </div>
  )
}

function MediaLibraryItem({
  file,
  selected,
  onSelect,
  loadUsage,
}: {
  file: UploadedFileInfo
  selected: boolean
  onSelect(file: UploadedFileInfo): void
  loadUsage(signal: AbortSignal): Promise<{ count: number }>
}) {
  const { t, locale } = useI18n()
  const [previewFailed, setPreviewFailed] = useState(false)
  const queryId = useId()
  const usage = useQuery({
    queryKey: ['media-library-usage', queryId, file.key],
    queryFn: ({ signal }) => loadUsage(signal),
    enabled: false,
    gcTime: 0,
    retry: false,
  })
  const preview = !previewFailed && /^image\/(jpeg|png|gif|webp|avif)$/.test(file.mimeType)
  return (
    <li className="flex min-w-0 flex-col gap-2 rounded-md border border-border p-3">
      <div className="flex min-w-0 items-center gap-3">
        {preview ? (
          <img
            src={file.url}
            alt=""
            loading="lazy"
            className="size-12 rounded-sm object-cover"
            onError={() => setPreviewFailed(true)}
          />
        ) : (
          <FileIcon aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
        )}
        <div className="min-w-0 text-sm">
          <p className="truncate font-medium" title={file.name}>
            {file.name}
          </p>
          <p className="truncate text-muted-foreground">{file.mimeType}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={selected}
          onClick={() => onSelect(file)}
        >
          {t(selected ? 'mediaLibrary:selected' : 'mediaLibrary:select')}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={usage.isFetching}
          onClick={() => void usage.refetch()}
        >
          {t(usage.isFetching ? 'common:loading' : 'mediaLibrary:usage')}
        </Button>
      </div>
      {usage.data && !usage.isFetching && !usage.isError && (
        <p role="status" className="text-xs text-muted-foreground">
          {t('mediaLibrary:count').replace('{count}', usage.data.count.toLocaleString(locale))}
        </p>
      )}
      {usage.isError && (
        <p role="alert" className="text-xs text-destructive">
          {t('mediaLibrary:usageError')}
        </p>
      )}
    </li>
  )
}
