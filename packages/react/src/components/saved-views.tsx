import * as React from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { SavedView, SavedViewSettings } from '@modern-admin/core'
import {
  Button,
  cn,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Field,
  FieldGroup,
  FieldLabel,
  Input,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@modern-admin/ui'
import { ArrowDown, ArrowUp, Bookmark } from 'lucide-react'
import { useCurrentUser, useFeatures } from '../hooks.js'
import { useAdminClient } from '../provider.js'
import { buildHref, useBasepath } from '../router.js'
import { useI18n } from '../i18n.js'
import { useDialogs } from '../dialogs.js'
import { useNotify } from '../notify.js'
import type { PropertyJSON } from '../types.js'

export function useSavedViews(resourceId: string, enabled: boolean, viewId?: string) {
  const client = useAdminClient()
  const { user } = useCurrentUser()
  const features = useFeatures()
  const supported = enabled && features.savedViews && Boolean(client.savedViews)
  const key = ['modern-admin', 'saved-views', user?.id, resourceId, viewId ?? null]
  const query = useQuery({
    queryKey: key,
    queryFn: () => client.savedViews!(resourceId),
    enabled: supported && Boolean(user),
    retry: false,
  })
  return { ...query, supported }
}

export function SavedViewsMenu({
  resourceId,
  selected,
  views,
  canShare,
  canSave,
  isPending,
  isError,
  retry,
  readSettings,
  select,
}: {
  resourceId: string
  selected?: SavedView
  views: SavedView[]
  canShare: boolean
  canSave: boolean
  isPending: boolean
  isError: boolean
  retry: () => void
  readSettings: () => SavedViewSettings
  select: (id?: string) => void
}) {
  const { t } = useI18n()
  const client = useAdminClient()
  const qc = useQueryClient()
  const dialogs = useDialogs()
  const basepath = useBasepath()
  const [dialog, setDialog] = React.useState<{ view?: SavedView } | null>(null)
  const notify = useNotify()
  const refresh = () => qc.invalidateQueries({ queryKey: ['modern-admin', 'saved-views'] })
  const remove = async (view: SavedView) => {
    if (
      !(await dialogs.confirm({
        title: t('views:delete'),
        description: t('views:deletePrompt', { name: view.name }),
      }))
    )
      return
    try {
      await client.deleteSavedView!(resourceId, view)
      select()
      await refresh()
    } catch {
      notify.error({ key: 'views:error' })
    }
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label={t('views:title')}
            className="max-w-48"
          >
            <Bookmark data-icon="inline-start" />
            <span className={cn('truncate', !selected && 'hidden sm:inline')}>
              {selected?.name ?? t('views:title')}
            </span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="max-h-[70dvh] w-60 overflow-auto">
          <DropdownMenuGroup>
            {isPending && <DropdownMenuLabel>{t('common:loading')}</DropdownMenuLabel>}
            {isError && <DropdownMenuItem onSelect={retry}>{t('views:retry')}</DropdownMenuItem>}
            <DropdownMenuItem onSelect={() => select()}>{t('views:default')}</DropdownMenuItem>
          </DropdownMenuGroup>
          {(['personal', 'shared'] as const).map((visibility) => {
            const group = views.filter((view) => view.visibility === visibility)
            if (!group.length) return null
            return (
              <DropdownMenuGroup key={visibility}>
                <DropdownMenuSeparator />
                <DropdownMenuLabel>{t(`views:${visibility}`)}</DropdownMenuLabel>
                {group.map((view) => (
                  <DropdownMenuItem key={view.id} onSelect={() => select(view.id)}>
                    <span className="truncate">{view.name}</span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuGroup>
            )
          })}
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            {client.createSavedView && (
              <DropdownMenuItem
                disabled={!canSave || isPending || isError}
                onSelect={() => setDialog({})}
              >
                {t('views:saveNew')}
              </DropdownMenuItem>
            )}
            {selected && selected.settings && (
              <>
                <DropdownMenuItem
                  onSelect={() => {
                    const href =
                      basepath + buildHref({ name: 'list', resourceId, viewId: selected.id })
                    void Promise.resolve()
                      .then(() =>
                        navigator.clipboard.writeText(new URL(href, window.location.origin).href),
                      )
                      .then(() => notify.success({ key: 'views:linkCopied' }))
                      .catch(() => notify.error({ key: 'views:error' }))
                  }}
                >
                  {t('views:copyLink')}
                </DropdownMenuItem>
                {selected.canUpdate && client.updateSavedView && (
                  <DropdownMenuItem onSelect={() => setDialog({ view: selected })}>
                    {t('views:update')}
                  </DropdownMenuItem>
                )}
              </>
            )}
            {selected?.canManage && client.deleteSavedView && (
              <DropdownMenuItem className="text-destructive" onSelect={() => void remove(selected)}>
                {t('views:delete')}
              </DropdownMenuItem>
            )}
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      {dialog && (
        <SaveViewDialog
          view={dialog.view}
          canShare={canShare}
          onClose={() => setDialog(null)}
          onSave={async (name, visibility) => {
            const input = { name, settings: readSettings() }
            const result = dialog.view
              ? await client.updateSavedView!(resourceId, dialog.view, input)
              : await client.createSavedView!(resourceId, { ...input, visibility })
            await refresh()
            select(result.id)
          }}
        />
      )}
    </>
  )
}

function SaveViewDialog({
  view,
  canShare,
  onClose,
  onSave,
}: {
  view?: SavedView
  canShare: boolean
  onClose: () => void
  onSave: (name: string, visibility: SavedView['visibility']) => Promise<void>
}) {
  const { t } = useI18n()
  const [name, setName] = React.useState(view?.name ?? '')
  const [visibility, setVisibility] = React.useState<SavedView['visibility']>(
    view?.visibility ?? 'personal',
  )
  const [saving, setSaving] = React.useState(false)
  const [error, setError] = React.useState(false)
  const id = React.useId()
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !saving) onClose()
      }}
    >
      <DialogContent labels={{ close: t('common:close') }}>
        <DialogHeader>
          <DialogTitle>{t(view ? 'views:update' : 'views:saveNew')}</DialogTitle>
          <DialogDescription>{t('views:saveHint')}</DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            if (saving || !name.trim()) return
            setSaving(true)
            setError(false)
            void onSave(name.trim(), visibility)
              .then(onClose)
              .catch(() => {
                setSaving(false)
                setError(true)
              })
          }}
        >
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor={id}>{t('views:name')}</FieldLabel>
              <Input
                id={id}
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={100}
                required
              />
            </Field>
            {canShare && !view && (
              <Field>
                <FieldLabel htmlFor={id + '-visibility'}>{t('views:visibility')}</FieldLabel>
                <Select
                  value={visibility}
                  onValueChange={(value) =>
                    setVisibility(value === 'shared' ? 'shared' : 'personal')
                  }
                >
                  <SelectTrigger id={id + '-visibility'}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="personal">{t('views:personal')}</SelectItem>
                      <SelectItem value="shared">{t('views:shared')}</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>
            )}
          </FieldGroup>
          {error && (
            <p role="alert" className="text-destructive">
              {t('views:error')}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={saving} onClick={onClose}>
              {t('common:cancel')}
            </Button>
            <Button type="submit" disabled={!name.trim() || saving}>
              {t('common:save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function ColumnOrderDialog({
  properties,
  onApply,
  close,
}: {
  properties: PropertyJSON[]
  onApply: (order: string[]) => void
  close: () => void
}) {
  const { t } = useI18n()
  const [columns, setColumns] = React.useState(properties)
  const move = (index: number, offset: number) => {
    const next = [...columns]
    const destination = index + offset
    next[index] = next[destination]!
    next[destination] = columns[index]!
    setColumns(next)
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <DialogContent labels={{ close: t('common:close') }}>
        <DialogHeader>
          <DialogTitle>{t('views:reorder')}</DialogTitle>
        </DialogHeader>
        <ul className="flex max-h-[55dvh] flex-col gap-2 overflow-auto">
          {columns.map(({ path, label }, index) => (
            <li key={path} className="flex items-center justify-between gap-2">
              <span className="break-all">{label}</span>
              <div className="flex gap-1">
                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  disabled={index === 0}
                  aria-label={t('views:up', { name: label })}
                  onClick={() => move(index, -1)}
                >
                  <ArrowUp />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  disabled={index === columns.length - 1}
                  aria-label={t('views:down', { name: label })}
                  onClick={() => move(index, 1)}
                >
                  <ArrowDown />
                </Button>
              </div>
            </li>
          ))}
        </ul>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={close}>
            {t('common:cancel')}
          </Button>
          <Button
            type="button"
            onClick={() => {
              onApply(columns.map(({ path }) => path))
              close()
            }}
          >
            {t('common:apply')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
