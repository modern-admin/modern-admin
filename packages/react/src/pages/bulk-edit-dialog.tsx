import * as React from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Badge,
  Button,
  DialogFooter,
  Field,
  FieldGroup,
  FieldLabel,
  Progress,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@modern-admin/ui'
import { ArrowRight, Download, Pencil, X } from 'lucide-react'
import {
  exportCsvCell,
  type BulkEditInput,
  type BulkEditJob,
  type BulkEditPreview,
  type BulkEditValue,
} from '@modern-admin/core'
import { confirmGuard } from '../action-guard.js'
import { AdminApiError } from '../client.js'
import { useDialogs } from '../dialogs.js'
import { downloadText, exportFilename } from '../export.js'
import { invalidateResourceData } from '../hooks.js'
import { useI18n } from '../i18n.js'
import { PropertyDisplay, PropertyEditor } from '../property-renderer.js'
import { useAdminClient } from '../provider.js'
import type { ListQuery, ResourceJSON } from '../types.js'
import { WorkflowDialogHeader } from './workflow-dialog-header.js'

export function BulkEditDialog({
  resource,
  selection,
  filters,
  onClose,
}: {
  resource: ResourceJSON
  selection: BulkEditInput['selection']
  filters: ListQuery['filters']
  onClose(): void
}): React.ReactElement {
  const { t, locale } = useI18n()
  const dialogs = useDialogs()
  const client = useAdminClient().bulkEdit!
  const cache = useQueryClient()
  const [values, setValues] = React.useState<Record<string, BulkEditValue | undefined>>({})
  const [preview, setPreview] = React.useState<BulkEditPreview>()
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState<{ key: string; params?: Record<string, unknown> }>()
  const { data: config, isError: fieldsError } = useQuery({
    gcTime: 0,
    queryKey: ['modern-admin', 'bulk-edit-fields', resource.id],
    queryFn: () => client.fields(resource.id),
  })
  const jobsKey = ['modern-admin', 'bulk-edit-jobs', resource.id]
  const jobs = useQuery({
    gcTime: 0,
    queryKey: jobsKey,
    queryFn: () => client.jobs(resource.id),
    refetchOnMount: 'always',
    refetchInterval: (query) => (query.state.data?.jobs.some(active) ? 1000 : false),
  })
  const props = resource.properties.filter((p) => config?.fields.includes(p.path))
  const changed = jobs.data?.jobs.map((job) => `${job.id}:${job.updated}`).join(',')
  React.useEffect(() => {
    if (changed) invalidateResourceData(cache, resource.id)
  }, [cache, changed, resource.id])

  const paths = Object.keys(values)
  const ready = paths.length > 0 && paths.every((field) => values[field] !== undefined)

  async function act(action: () => Promise<void>) {
    setBusy(true)
    setError(undefined)
    try {
      await action()
    } catch (error) {
      setError(describeError(error))
    } finally {
      setBusy(false)
    }
  }

  function change(field: string, value: BulkEditValue | undefined) {
    setPreview(undefined)
    setValues((current) => ({ ...current, [field]: value }))
  }

  return (
    <>
      <WorkflowDialogHeader icon={Pencil} title={t('bulkEdit:title')}>
        {t(selection.mode === 'all' ? 'bulkEdit:targetAll' : 'bulkEdit:targetSelected', {
          count: selection.mode === 'all' ? selection.excludeIds.length : selection.ids.length,
        })}
      </WorkflowDialogHeader>
      <div className="flex max-h-[58dvh] min-w-0 flex-col gap-4 overflow-auto p-1">
        <FieldGroup className="gap-3">
          {props.some((property) => !paths.includes(property.path)) && (
            <Field>
              <FieldLabel htmlFor="bulk-edit-field" className="sr-only">
                {t('bulkEdit:addField')}
              </FieldLabel>
              <Select value="" disabled={busy} onValueChange={(field) => change(field, undefined)}>
                <SelectTrigger id="bulk-edit-field">
                  <SelectValue placeholder={t('bulkEdit:addField')} />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {props
                      .filter((property) => !paths.includes(property.path))
                      .map((property) => (
                        <SelectItem key={property.path} value={property.path}>
                          {property.label}
                        </SelectItem>
                      ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>
          )}
          {paths.map((field) => {
            const property = props.find((candidate) => candidate.path === field)
            if (!property) return null
            return (
              <Field key={field} className="min-w-0 rounded-lg border border-border bg-card p-3">
                <FieldLabel htmlFor={`bulk-edit-${field}`}>{property.label}</FieldLabel>
                {values[field] === null ? (
                  <span className="text-sm text-muted-foreground">{t('bulkEdit:emptyValue')}</span>
                ) : (
                  <PropertyEditor
                    id={`bulk-edit-${field}`}
                    property={property}
                    resourceId={resource.id}
                    value={values[field]}
                    disabled={busy}
                    onChange={(value) => change(field, value as BulkEditValue | undefined)}
                  />
                )}
                <div className="flex flex-wrap gap-2">
                  {!property.isRequired && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busy}
                      onClick={() => change(field, values[field] === null ? undefined : null)}
                    >
                      {t(values[field] === null ? 'bulkEdit:setValue' : 'bulkEdit:emptyValue')}
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    onClick={() => {
                      setPreview(undefined)
                      setValues(({ [field]: _removed, ...rest }) => rest)
                    }}
                  >
                    <X data-icon="inline-start" />
                    {t('bulkEdit:removeField')}
                  </Button>
                </div>
              </Field>
            )
          })}
        </FieldGroup>
        {(error || fieldsError || jobs.isError) && (
          <p role="alert" className="text-sm text-destructive">
            {t(error?.key ?? 'bulkEdit:error', {
              ...error?.params,
              label:
                props.find((p) => p.path === error?.params?.field)?.label ?? error?.params?.field,
            })}
          </p>
        )}
        {preview && (
          <section
            aria-label={t('bulkEdit:preview')}
            className="flex flex-col gap-2.5 border-t border-border pt-3"
          >
            <p
              role="status"
              className="rounded-lg border border-border bg-muted/40 p-2.5 text-sm font-medium tabular-nums"
            >
              {t('bulkEdit:previewCount', { ...preview })}
            </p>
            <ul className="flex flex-col gap-2 text-sm">
              {preview.samples.map((sample) => (
                <li
                  key={sample.id}
                  className="flex flex-col gap-1 rounded-md border border-border p-2"
                >
                  <span className="truncate text-sm font-medium" title={sample.title || sample.id}>
                    {sample.title || sample.id}
                  </span>
                  {sample.changes.map(({ field, before, after }) => {
                    const property = props.find((p) => p.path === field)
                    if (!property) return null
                    return (
                      <div key={field} className="flex flex-wrap items-baseline gap-2">
                        <span className="font-medium">{property.label}</span>
                        <span className="break-all rounded bg-muted/60 px-1.5 py-0.5 text-muted-foreground">
                          <PropertyDisplay property={property} value={before} />
                        </span>
                        <ArrowRight
                          className="size-3.5 self-center text-muted-foreground"
                          aria-hidden="true"
                        />
                        <span className="break-all rounded bg-primary/10 px-1.5 py-0.5 text-foreground">
                          <PropertyDisplay property={property} value={after} />
                        </span>
                      </div>
                    )
                  })}
                </li>
              ))}
            </ul>
          </section>
        )}
        {Boolean(jobs.data?.jobs.length) && (
          <section className="flex flex-col gap-2.5 border-t border-border pt-3">
            <h3 className="text-sm font-semibold">{t('bulkEdit:jobs')}</h3>
            <ul aria-label={t('bulkEdit:jobs')} className="flex flex-col gap-2">
              {jobs.data!.jobs.map((job) => (
                <li
                  key={job.id}
                  className="flex flex-col gap-2 rounded-md border border-border p-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-medium">
                      {new Date(job.createdAt).toLocaleString(locale)}
                    </span>
                    <Badge variant={job.status === 'failed' ? 'destructive' : 'secondary'}>
                      {t(
                        job.status === 'cancelling'
                          ? 'bulkEdit:cancelling'
                          : `transfer:job.${job.status}`,
                      )}
                    </Badge>
                  </div>
                  {active(job) && (
                    <Progress
                      aria-label={t('bulkEdit:jobs')}
                      value={(100 * job.processed) / job.total}
                    />
                  )}
                  <p className="text-xs text-muted-foreground">
                    {t('bulkEdit:progress', { ...job })}
                  </p>
                  <div className="flex flex-wrap justify-end gap-2">
                    {active(job) && job.status !== 'cancelling' && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={busy}
                        onClick={() =>
                          void act(async () => {
                            await client.cancel(resource.id, job.id)
                            await cache.cancelQueries({ queryKey: jobsKey, exact: true })
                            await jobs.refetch()
                          })
                        }
                      >
                        {t('common:cancel')}
                      </Button>
                    )}
                    {(job.status === 'cancelled' || job.status === 'failed') &&
                      job.processed < job.total && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={busy}
                          onClick={() =>
                            void act(async () => {
                              await client.retry(resource.id, job.id)
                              await cache.cancelQueries({ queryKey: jobsKey, exact: true })
                              await jobs.refetch()
                            })
                          }
                        >
                          {t('bulkEdit:resume')}
                        </Button>
                      )}
                    {!active(job) && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={busy}
                        onClick={() =>
                          void act(async () => {
                            const report = await client.report(resource.id, job.id)
                            const rows = [
                              [t('bulkEdit:record'), t('transfer:status')],
                              ...report.rows.map((row) => [
                                row.id,
                                t(`bulkEdit:outcome.${row.outcome}`),
                              ]),
                            ]
                            downloadText(
                              exportFilename(
                                `${resource.id}-bulk-edit`,
                                'csv',
                                new Date(job.createdAt),
                              ),
                              'text/csv',
                              rows.map((row) => row.map(exportCsvCell).join(',')).join('\r\n'),
                            )
                          })
                        }
                      >
                        <Download data-icon="inline-start" />
                        {t('transfer:downloadReport')}
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
      <DialogFooter className="flex-row flex-wrap justify-end border-t border-border pt-3">
        <Button type="button" variant="ghost" onClick={onClose}>
          {t('common:close')}
        </Button>
        <Button
          type="button"
          variant={preview ? 'outline' : 'default'}
          disabled={busy || !ready}
          onClick={() =>
            void act(async () => {
              setPreview(undefined)
              setPreview(
                await client.preview(resource.id, {
                  selection,
                  filters,
                  changes: values as BulkEditInput['changes'],
                }),
              )
            })
          }
        >
          {t('bulkEdit:preview')}
        </Button>
        {preview && (
          <Button
            type="button"
            disabled={busy || !preview.total}
            onClick={() =>
              void act(async () => {
                if (!(await confirmGuard({ guard: config?.guard }, dialogs))) return
                await client.start(resource.id, preview.id)
                setPreview(undefined)
                setValues({})
                await cache.cancelQueries({ queryKey: jobsKey, exact: true })
                await jobs.refetch()
              })
            }
          >
            {t('bulkEdit:apply', { count: preview.total })}
          </Button>
        )}
      </DialogFooter>
    </>
  )
}

function active(job: BulkEditJob) {
  return job.status === 'queued' || job.status === 'running' || job.status === 'cancelling'
}

function describeError(error: unknown) {
  if (error instanceof AdminApiError) {
    if (error.status === 404) return { key: 'bulkEdit:expired' }
    try {
      const body = JSON.parse(error.message) as { code?: string; field?: string; limit?: number }
      if (body.code === 'bulkEdit:limit' || body.code === 'bulkEdit:invalidValue') {
        return { key: body.code, params: { field: body.field, limit: body.limit } }
      }
    } catch {
      // Proxies can return a plain-text response.
    }
  }
  return { key: 'bulkEdit:error' }
}
