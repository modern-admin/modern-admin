import * as React from 'react'
import type { AssistantDocument } from '@modern-admin/core'
import { renderAssistantDocument } from '@modern-admin/documents'
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@modern-admin/ui'
import { Download, Eye, Pencil } from 'lucide-react'
import { downloadText } from '../export.js'
import { useI18n } from '../i18n.js'

function filename(title: string): string {
  const clean = title
    .normalize('NFC')
    .replace(/[^\p{L}\p{M}\p{N}_. -]/gu, '-')
    .replace(/^[. -]+|[. -]+$/g, '')
    .replace(/\.html$/i, '')
  return (clean || 'document') + '.html'
}

export function AssistantDocumentCard({
  document,
  taskId,
  onEdit,
}: {
  document: AssistantDocument
  taskId: string
  onEdit: (message: string) => void
}): React.ReactElement {
  const { t, locale } = useI18n()
  const [open, setOpen] = React.useState(false)
  const [theme, setTheme] = React.useState<'light' | 'dark' | ''>('')
  const description = t(
    document.format === 'report'
      ? 'aiAssistant:document.report'
      : 'aiAssistant:document.presentation',
  )
  const labels = React.useMemo(
    () => ({
      previous: t('common:previous'),
      next: t('common:next'),
      fullscreen: t('aiAssistant:document.fullscreen'),
      print: t('aiAssistant:document.print'),
      navigation: t('aiAssistant:document.pages'),
      zoom: t('aiAssistant:document.zoom'),
      partial: t('aiAssistant:cards.partial'),
      source: t('aiAssistant:cards.source'),
    }),
    [t],
  )
  const content = React.useMemo(
    () =>
      theme
        ? {
            ...document,
            theme: { ...document.theme, mode: theme },
          }
        : document,
    [document, theme],
  )
  const options = React.useMemo(() => ({ locale, labels }), [locale, labels])
  const thumbnail = React.useMemo(
    () => renderAssistantDocument(content, { ...options, thumbnail: true }),
    [content, options],
  )
  const html = React.useMemo(
    () => (open ? renderAssistantDocument(content, options) : ''),
    [open, content, options],
  )
  const download = () =>
    downloadText(
      filename(document.title),
      'text/html',
      html || renderAssistantDocument(content, options),
    )
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <div className="flex min-w-0 flex-col gap-3">
        <div>
          <h4 className="font-semibold">{document.title}</h4>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
        <iframe
          aria-hidden="true"
          tabIndex={-1}
          title={document.title}
          className="pointer-events-none h-40 w-full rounded-md border border-border"
          sandbox=""
          srcDoc={thumbnail}
          loading="lazy"
        />
        <div className="flex flex-wrap gap-2">
          <DialogTrigger asChild>
            <Button size="sm" type="button" variant="outline">
              <Eye data-icon="inline-start" />
              {t('aiAssistant:document.preview')}
            </Button>
          </DialogTrigger>
          <Button size="sm" type="button" variant="outline" onClick={download}>
            <Download data-icon="inline-start" />
            {t('aiAssistant:document.download')}
          </Button>
          <Button
            size="sm"
            type="button"
            variant="ghost"
            onClick={() =>
              onEdit(t('aiAssistant:document.editPrompt', { id: taskId, title: document.title }))
            }
          >
            <Pencil data-icon="inline-start" />
            {t('common:edit')}
          </Button>
        </div>
      </div>
      <DialogContent
        className="inset-0 flex h-dvh max-h-dvh w-full max-w-none translate-x-0 translate-y-0 flex-col gap-3 overflow-hidden rounded-none p-3 data-[state=open]:animate-none sm:rounded-none sm:p-5"
        labels={{ close: t('common:close') }}
      >
        <DialogHeader className="pr-10 text-left">
          <DialogTitle className="break-words">{document.title}</DialogTitle>
          <DialogDescription className="sr-only">{description}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" type="button" variant="outline" onClick={download}>
            <Download data-icon="inline-start" />
            {t('aiAssistant:document.download')}
          </Button>
          <select
            className="h-8 max-w-full rounded-md border border-border bg-background px-2 text-sm"
            aria-label={t('aiAssistant:document.theme')}
            value={theme}
            onChange={(event) => {
              const mode = event.currentTarget.value
              setTheme(mode === 'light' || mode === 'dark' ? mode : '')
            }}
          >
            <option value="">{t('aiAssistant:document.theme')}</option>
            <option value="light">{t('aiAssistant:document.light')}</option>
            <option value="dark">{t('aiAssistant:document.dark')}</option>
          </select>
        </div>
        {open && (
          <iframe
            className="min-h-0 w-full flex-1 rounded-md border border-border"
            title={document.title}
            srcDoc={html}
            sandbox="allow-scripts allow-modals"
            allow="fullscreen"
          />
        )}
      </DialogContent>
    </Dialog>
  )
}
