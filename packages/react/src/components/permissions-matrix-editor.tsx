import * as React from 'react'
import { useQuery } from '@tanstack/react-query'
import { permissionsAllow, type RolePermissions } from '@modern-admin/core'
import {
  Badge,
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@modern-admin/ui'
import { useWatch, type Control } from 'react-hook-form'
import { useI18n } from '../i18n.js'
import { useAdminClient } from '../provider.js'
import { useCurrentUser, useResources } from '../hooks.js'
import type { PermissionMatrixResource, RolePreviewInput } from '../client.js'

function grants(matrix: RolePermissions) {
  return Object.entries(matrix).flatMap(([resource, actions]) =>
    actions.map((action) => JSON.stringify([resource, action])),
  )
}

export function PermissionsMatrixEditor({
  control,
  resourceId,
  roleId,
  value,
  onChange,
  disabled,
}: {
  control: Control<Record<string, unknown>>
  resourceId?: string
  roleId?: string
  value: unknown
  onChange: (value: RolePermissions) => void
  disabled?: boolean
}): React.ReactElement {
  const { t } = useI18n()
  const resources = useResources()
  const idPath =
    resources
      .find((resource) => resource.id === resourceId)
      ?.properties.find((property) => property.isId)?.path ?? 'id'
  const roleName = useWatch({ control, name: idPath })
  const [open, setOpen] = React.useState(false)
  const matrix = Object.fromEntries(
    Object.entries(value && typeof value === 'object' && !Array.isArray(value) ? value : {}).filter(
      (entry): entry is [string, string[]] =>
        Array.isArray(entry[1]) && entry[1].every((action) => typeof action === 'string'),
    ),
  )
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" className="self-start" disabled={disabled}>
          {t('permissions:title')}
        </Button>
      </DialogTrigger>
      {open && (
        <MatrixDialog
          initial={matrix}
          roleId={roleId}
          roleName={roleId ?? String(roleName ?? '')}
          onApply={(draft) => {
            onChange(draft)
            setOpen(false)
          }}
          close={() => setOpen(false)}
        />
      )}
    </Dialog>
  )
}

function MatrixDialog({
  initial,
  roleId,
  roleName,
  onApply,
  close,
}: {
  initial: RolePermissions
  roleId?: string
  roleName: string
  onApply: (value: RolePermissions) => void
  close: () => void
}) {
  const { t } = useI18n()
  const client = useAdminClient()
  const { user } = useCurrentUser()
  const resources = useResources()
  const catalog = useQuery({
    queryKey: ['modern-admin', 'permissions-matrix', user?.id, roleId],
    queryFn: () => client.permissionMatrix!(roleId),
    gcTime: 0,
    retry: false,
  })
  const [draft, setDraft] = React.useState(initial)
  const [review, setReview] = React.useState(false)
  const [resourceId, setResourceId] = React.useState('')
  const [recordId, setRecordId] = React.useState('')
  const [previewInput, setPreviewInput] = React.useState<RolePreviewInput | null>(null)
  const preview = useQuery({
    queryKey: ['modern-admin', 'permissions-preview', user?.id, previewInput],
    queryFn: () => client.previewRolePermissions!(previewInput!),
    enabled: previewInput !== null,
    gcTime: 0,
    retry: false,
  })
  const entries = catalog.data ?? []
  const savedGrants = new Map(Object.entries(initial))
  const draftGrants = new Map(Object.entries(draft))
  const actionNames = Array.from(
    new Set([
      '*',
      ...entries.flatMap((resource) => resource.actions),
      ...Object.values(initial).flat(),
    ]),
  )
  const rows: PermissionMatrixResource[] = [
    { id: '*', name: t('permissions:allResources'), actions: actionNames },
    ...entries.map((resource) => ({
      ...resource,
      name: resources.find((entry) => entry.id === resource.id)?.name ?? resource.name,
      actions: [...new Set(['*', ...resource.actions, ...(savedGrants.get(resource.id) ?? [])])],
    })),
    ...Object.keys(initial)
      .filter((id) => id !== '*' && !entries.some((entry) => entry.id === id))
      .map((id) => ({ id, name: id, actions: ['*', ...(initial[id] ?? [])] })),
  ]
  const previous = new Set(grants(initial))
  const current = new Set(grants(draft))
  const added = [...current].filter((grant) => !previous.has(grant))
  const removed = [...previous].filter((grant) => !current.has(grant))
  const dirty = added.length + removed.length > 0
  const formatGrant = (grant: string) => {
    const [resource, action] = JSON.parse(grant) as [string, string]
    return `${rows.find((item) => item.id === resource)?.name ?? resource} / ${action === '*' ? t('permissions:allActions') : action}`
  }
  const toggle = (resource: string, action: string, checked: boolean) => {
    const next = new Map(draftGrants)
    const actions = (next.get(resource) ?? []).filter((name) => name !== action)
    if (checked) actions.push(action)
    if (actions.length) next.set(resource, actions)
    else next.delete(resource)
    setDraft(Object.fromEntries(next))
    setPreviewInput(null)
  }

  return (
    <DialogContent
      className="max-h-[90dvh] grid-rows-[auto_minmax(0,1fr)_auto] sm:max-w-5xl"
      labels={{ close: t('common:close') }}
    >
      <DialogHeader>
        <DialogTitle>{t('permissions:title')}</DialogTitle>
        <DialogDescription>
          {t(review ? 'permissions:reviewHint' : 'permissions:wildcardHint')}
        </DialogDescription>
      </DialogHeader>
      {/* Keep focus rings inside the scrollable area and align its contents with the header. */}
      <div className="-m-1 flex min-h-0 min-w-0 flex-col gap-4 overflow-auto p-1">
        {catalog.isPending && <p role="status">{t('common:loading')}</p>}
        {catalog.isError && <p role="alert">{t('permissions:error')}</p>}
        {catalog.isSuccess && !review && (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">{t('permissions:resource')}</TableHead>
                  {actionNames.map((action) => (
                    <TableHead scope="col" key={action}>
                      {action === '*' ? t('permissions:allActions') : action}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((resource) => (
                  <TableRow key={resource.id}>
                    <th scope="row" className="p-2 text-start font-medium">
                      {resource.name}
                    </th>
                    {actionNames.map((action) => {
                      const explicit = draftGrants.get(resource.id)?.includes(action) ?? false
                      const inherited = !explicit && permissionsAllow(draft, resource.id, action)
                      return (
                        <TableCell key={action}>
                          {resource.actions.includes(action) && (
                            <Checkbox
                              aria-label={`${resource.name} / ${action === '*' ? t('permissions:allActions') : action}${inherited ? ' · ' + t('permissions:inherited') : ''}`}
                              checked={inherited ? 'indeterminate' : explicit}
                              disabled={inherited}
                              onCheckedChange={(checked) =>
                                toggle(resource.id, action, checked === true)
                              }
                            />
                          )}
                        </TableCell>
                      )
                    })}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {client.previewRolePermissions && (
              <section className="flex flex-col gap-3">
                <h3 className="font-medium">{t('permissions:preview')}</h3>
                <p className="text-sm text-muted-foreground">{t('permissions:previewHint')}</p>
                <FieldGroup className="sm:flex-row sm:items-end">
                  <Field>
                    <FieldLabel htmlFor="matrix-resource">{t('permissions:resource')}</FieldLabel>
                    <Select
                      value={resourceId}
                      onValueChange={(id) => {
                        setResourceId(id)
                        setRecordId('')
                        setPreviewInput(null)
                      }}
                    >
                      <SelectTrigger id="matrix-resource">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          {rows.slice(1, entries.length + 1).map((entry) => (
                            <SelectItem key={entry.id} value={entry.id}>
                              {entry.name}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="matrix-record">{t('permissions:recordId')}</FieldLabel>
                    <Input
                      id="matrix-record"
                      value={recordId}
                      onChange={(event) => {
                        setRecordId(event.target.value)
                        setPreviewInput(null)
                      }}
                    />
                  </Field>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={!resourceId || !roleName.trim() || preview.isFetching}
                    onClick={() => {
                      if (previewInput) void preview.refetch()
                      else
                        setPreviewInput({
                          resourceId,
                          roleId,
                          roleName,
                          recordId: recordId.trim() || undefined,
                          permissions: draft,
                        })
                    }}
                  >
                    {t('permissions:check')}
                  </Button>
                </FieldGroup>
                {preview.isFetching && <p role="status">{t('common:loading')}</p>}
                {preview.isError && <p role="alert">{t('permissions:error')}</p>}
                {previewInput && preview.data && (
                  <ul className="flex flex-wrap gap-2" aria-live="polite">
                    {Object.entries(preview.data).map(([action, verdict]) => (
                      <li key={action}>
                        <Badge variant="outline">
                          {action} · {t(`permissions:${verdict}`)}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}
          </>
        )}
        {review && (
          <ul className="flex flex-col gap-2 break-all">
            {added.map((grant) => (
              <li key={grant}>
                <Badge variant="secondary">{t('permissions:added')}</Badge> {formatGrant(grant)}
              </li>
            ))}
            {removed.map((grant) => (
              <li key={grant}>
                <Badge variant="outline">{t('permissions:removed')}</Badge> {formatGrant(grant)}
              </li>
            ))}
          </ul>
        )}
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={review ? () => setReview(false) : close}>
          {t(review ? 'common:back' : 'common:cancel')}
        </Button>
        <Button
          type="button"
          disabled={!dirty || !catalog.isSuccess}
          onClick={review ? () => onApply(draft) : () => setReview(true)}
        >
          {t(review ? 'permissions:apply' : 'permissions:review')}
        </Button>
      </DialogFooter>
    </DialogContent>
  )
}
