// Edit / new page driven by react-hook-form + zodResolver. The Zod schema
// is derived dynamically from the resource's editable PropertyJSON list via
// `buildValidationSchema()` — every property type maps to the right runtime
// check, with localized error messages. Field-level server errors from
// `record.errors` are projected back onto the form via setError, and global
// success/failure messages surface as toasts.

import * as React from 'react'
import { useForm, useWatch, type Control, type SubmitHandler } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Empty,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  Form,
  Kbd,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  getModKeyLabel,
  Alert,
  AlertTitle,
  AlertDescription,
} from '@modern-admin/ui'
import { AlertCircle, Eye, Plus, Save, Sparkles, Trash2, X } from 'lucide-react'
import {
  useCreateRecord,
  useDeleteRecord,
  useFeatures,
  useCurrentUser,
  useRecord,
  useResource,
  useUpdateRecord,
} from '../hooks.js'
import { AdminApiError, parseApiError } from '../client.js'
import { useAdminClient } from '../provider.js'
import { RecordFormField } from '../components/record-form-field.js'
import { Link, useNavigate } from '../router.js'
import { useI18n } from '../i18n.js'
import { useNotify } from '../notify.js'
import { useHotkey } from '../use-hotkey.js'
import { PageBreadcrumbs, homeCrumb } from '../breadcrumbs.js'
import type { BreadcrumbItemSpec } from '../breadcrumbs.js'
import { buildValidationSchema, defaultValueFor } from '../validation.js'
import { evaluateShowWhen } from '../show-when.js'
import type { PropertyJSON } from '../types.js'
import { useDialogs } from '../dialogs.js'
import { RevisionsButton } from '../components/revisions-button.js'
import { AiFillDialog } from '../components/ai-fill-dialog.js'
import { visibleRecordProperties } from '../relations.js'
import { isActionAllowedForResource, isRecordActionAllowed } from '../action-menu.js'

export interface ResourceEditPageProps {
  resourceId: string
  recordId?: string
}

/**
 * Defensive coercion applied to values returned by `aiFillFromImage` before
 * they reach `form.setValue`. The backend already normalises numbers/dates/
 * enums/references; this is a last-line check so an unexpected stringy
 * number does not poison a numeric field's state and so out-of-domain enum
 * values are dropped rather than silently committed. Returns `undefined` to
 * mean "drop this value, keep the existing form state".
 */
function coerceAiFillValue(property: PropertyJSON, value: unknown): unknown {
  if (value === null || value === undefined) return undefined
  // Enum-style: snap by exact / case-insensitive value or label.
  if (property.availableValues?.length) {
    if (typeof value !== 'string') return undefined
    const trimmed = value.trim()
    if (trimmed === '') return undefined
    const lower = trimmed.toLowerCase()
    const match =
      property.availableValues.find((v) => v.value === trimmed) ??
      property.availableValues.find((v) => v.value.toLowerCase() === lower) ??
      property.availableValues.find((v) => v.label.toLowerCase() === lower)
    return match?.value
  }
  // References: keep id-shaped scalars only (string or number).
  if (property.reference) {
    if (typeof value === 'string' || typeof value === 'number') return value
    return undefined
  }
  switch (property.type) {
    case 'bigint':
    case 'biginteger': {
      // BigInt values are transported as digit strings end-to-end (matches
      // BaseRecord.toJSON + the Prisma adapter's accept-string write path).
      // Never round-trip via Number() — values >2^53 would lose precision.
      if (typeof value === 'bigint') return value.toString()
      if (typeof value === 'number') {
        if (!Number.isFinite(value) || !Number.isInteger(value)) return undefined
        return String(value)
      }
      if (typeof value !== 'string') return undefined
      const trimmed = value.trim().replace(/[\s_]/g, '')
      return /^-?\d+$/.test(trimmed) ? trimmed : undefined
    }
    case 'number':
    case 'float':
    case 'currency':
    case 'money':
    case 'decimal':
    case 'integer': {
      if (typeof value === 'number') return Number.isFinite(value) ? value : undefined
      if (typeof value !== 'string') return undefined
      const trimmed = value.trim().replace(/[^\d.,\-+eE]/g, '')
      if (trimmed === '' || trimmed === '-' || trimmed === '+') return undefined
      const lastDot = trimmed.lastIndexOf('.')
      const lastComma = trimmed.lastIndexOf(',')
      const normalised =
        lastDot >= lastComma
          ? trimmed.replace(/,/g, '')
          : trimmed.replace(/\./g, '').replace(',', '.')
      const n = Number(normalised)
      if (!Number.isFinite(n)) return undefined
      return property.type === 'integer' ? Math.trunc(n) : n
    }
    case 'boolean':
      if (typeof value === 'boolean') return value
      if (typeof value === 'number') return value !== 0
      if (typeof value === 'string') {
        const t = value.trim().toLowerCase()
        if (['true', 'yes', 'y', '1', 'on'].includes(t)) return true
        if (['false', 'no', 'n', '0', 'off'].includes(t)) return false
      }
      return undefined
    case 'date':
    case 'datetime':
    case 'datetime-local':
      // Keep ISO-ish strings; date pickers cope with both YYYY-MM-DD and full
      // ISO. Reject anything that doesn't at least look year-prefixed so we
      // don't push "12 March 2026" into a <DatePicker>.
      if (typeof value !== 'string') return undefined
      return /^\d{4}-\d{2}-\d{2}/.test(value.trim()) ? value.trim() : undefined
    default:
      return value
  }
}

type FormValues = Record<string, unknown>

export function ResourceEditPage({
  resourceId,
  recordId,
}: ResourceEditPageProps): React.ReactElement {
  const resource = useResource(resourceId)
  const existing = useRecord(resourceId, recordId)
  const create = useCreateRecord(resourceId)
  const update = useUpdateRecord(resourceId)
  const remove = useDeleteRecord(resourceId)
  const features = useFeatures()
  const navigate = useNavigate()
  const { t, locale } = useI18n()
  const notify = useNotify()
  const dialogs = useDialogs()
  const isNew = !recordId
  const { user, organizationId } = useCurrentUser()
  const client = useAdminClient()

  const editable = React.useMemo<PropertyJSON[]>(() => {
    if (!resource) return []
    const view = isNew ? 'new' : 'edit'
    const order = isNew
      ? (resource.propertyOrder?.new ?? resource.propertyOrder?.edit)
      : resource.propertyOrder?.edit
    return visibleRecordProperties(resource.properties, view, order).filter((p) => !p.isDisabled)
  }, [isNew, resource])

  // The validation schema needs to consult the live form values so it can
  // skip required/format checks for fields hidden by `showWhen`. We can't
  // call `form.getValues` here (the form isn't built yet), so we route
  // through a ref filled in below — the schema closure reads from the ref
  // at validation time, not at build time.
  const getValuesRef = React.useRef<() => Record<string, unknown>>(() => ({}))

  // Re-build the schema when locale changes so error messages re-translate.
  const schema = React.useMemo(
    () => buildValidationSchema(editable, t, () => getValuesRef.current()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [editable, locale],
  )
  const defaults = React.useMemo<FormValues>(() => {
    const out: FormValues = {}
    for (const p of editable) out[p.path] = defaultValueFor(p)
    return out
  }, [editable])

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: defaults,
  })

  // Keep the ref pointing at the latest getValues so the schema closure
  // always sees the current form snapshot.
  getValuesRef.current = form.getValues

  // Track which recordId has already been hydrated so background refetches
  // don't overwrite user edits after the initial load.
  const editingVersion = React.useRef<string | undefined>(undefined)
  const hydratedRecordIdRef = React.useRef<string | undefined>(undefined)

  // localStorage key for the per-resource new-record draft. We persist the
  // form snapshot here whenever the user has typed anything but not yet
  // submitted, so that closing the tab / navigating away doesn't lose work.
  const draftKey =
    isNew && user?.id
      ? `modern-admin:draft:v2:${JSON.stringify(
          organizationId
            ? [client.apiBaseUrl ?? '', user.id, resourceId, organizationId]
            : [client.apiBaseUrl ?? '', user.id, resourceId],
        )}`
      : null

  // Once-per-resource init flag for the new-record form. Gates the whole
  // initialisation block — without this, every dep change in the hydration
  // effect (e.g. a background `useResource` refetch bumping the `defaults`
  // reference) would re-run `form.reset(defaults)` and wipe the user's
  // in-progress input (and any draft we just restored).
  const newFormInitForRef = React.useRef<string | undefined>(undefined)

  // When we programmatically reset the form (draft restore / undo), we don't
  // want that synthetic change to trigger the persistence watcher and re-save
  // a draft that we just decided not to keep.
  const skipNextPersistRef = React.useRef(false)

  // Hard off-switch for draft persistence, set by `clearDraft` after a
  // successful submit. Between the submit and the unmount of this form,
  // cache invalidations (mutation fan-out, the realtime bridge echoing the
  // just-created record back to this tab) can re-render the page and fire
  // the watch subscription with the submitted values still in the form —
  // re-saving the draft that was just cleared. The flag stays on until the
  // hydration effect re-initialises the form for the next `/new` visit.
  const draftPersistDisabledRef = React.useRef(false)

  // Hydrate when the existing record arrives (edit mode) or after the resource
  // schema settles (new mode).
  React.useEffect(() => {
    if (!recordId) {
      // New-record form: initialise exactly once per resource. Second and
      // later runs (triggered by background refetches changing `editable` /
      // `defaults` references) must NOT touch the form — `form.reset(...)`
      // would wipe the user's in-progress input.
      hydratedRecordIdRef.current = undefined
      if (newFormInitForRef.current === (draftKey ?? resourceId)) return
      // Defer until the schema has loaded — otherwise we'd "initialise"
      // against an empty defaults map and then refuse to ever re-init.
      if (editable.length === 0) return
      newFormInitForRef.current = draftKey ?? resourceId
      skipNextPersistRef.current = false
      draftPersistDisabledRef.current = false

      // Attempt to restore a saved draft. If we find one, reset to the
      // merged snapshot and surface a bottom-center toast with an Undo
      // action. If not, fall back to a single reset to defaults.
      let draft: FormValues | null = null
      if (draftKey && typeof window !== 'undefined') {
        try {
          const stored = window.localStorage.getItem(draftKey)
          if (stored) draft = JSON.parse(stored) as FormValues
        } catch {
          /* corrupted JSON — ignore */
        }
      }

      if (draft && typeof draft === 'object') {
        const merged: FormValues = { ...defaults }
        for (const p of editable) {
          if (Object.prototype.hasOwnProperty.call(draft, p.path)) {
            merged[p.path] = (draft as FormValues)[p.path]
          }
        }
        skipNextPersistRef.current = true
        form.reset(merged)
        notify.raw(t('common:draftRestored'), {
          position: 'bottom-center',
          duration: 8000,
          action: {
            label: t('common:undoDraftRestore'),
            onClick: () => {
              skipNextPersistRef.current = true
              form.reset(defaults)
              try {
                if (draftKey) window.localStorage.removeItem(draftKey)
              } catch {
                /* ignore */
              }
            },
          },
        })
      } else {
        form.reset(defaults)
      }
      return
    }
    // Wait until both the resource schema and the record data are ready.
    // Without this guard an early fire with editable=[] would wipe the form.
    if (editable.length === 0 || !existing.data) return
    // Hydrate only once per record — prevents background refetches from
    // overwriting in-progress user edits.
    if (hydratedRecordIdRef.current === recordId) return
    hydratedRecordIdRef.current = recordId
    editingVersion.current = existing.data.record.version
    // Switching into edit mode invalidates any prior new-form init — so the
    // next visit to `/new` (potentially in a reused component instance)
    // restores the draft / resets to defaults instead of keeping the edit
    // record's values.
    newFormInitForRef.current = undefined

    const params = existing.data.record.params
    const merged: FormValues = { ...defaults }
    for (const p of editable) {
      const v = params[p.path]
      if (p.type === 'boolean') merged[p.path] = Boolean(v)
      else if (v == null) merged[p.path] = defaultValueFor(p)
      else merged[p.path] = v
    }
    form.reset(merged)
  }, [recordId, existing.data, editable, defaults, form, draftKey, resourceId, notify, t])

  // Persist the form snapshot to localStorage on every change in new mode.
  // We only write when at least one field deviates from defaults; when the
  // form is back to pristine state we delete the key so the user isn't
  // greeted with an "empty draft" toast on reopen.
  React.useEffect(() => {
    if (!isNew || !draftKey || editable.length === 0 || typeof window === 'undefined') return
    const subscription = form.watch((values) => {
      if (draftPersistDisabledRef.current) return
      if (skipNextPersistRef.current) {
        skipNextPersistRef.current = false
        return
      }
      let isDirty = false
      const sanitized: FormValues = {}
      for (const p of editable) {
        const v = (values as FormValues)[p.path]
        // Never persist secrets to localStorage — password fields would leave
        // the plaintext sitting in the browser's draft store indefinitely.
        if (p.type === 'password') continue
        // Skip non-serializable values (File objects from file inputs).
        if (v instanceof File) continue
        if (Array.isArray(v) && v.some((x) => x instanceof File)) continue
        sanitized[p.path] = v
        if (!valuesEqual(v, defaults[p.path])) isDirty = true
      }
      try {
        if (isDirty) {
          window.localStorage.setItem(draftKey, JSON.stringify(sanitized))
        } else {
          window.localStorage.removeItem(draftKey)
        }
      } catch {
        /* quota / disabled storage — ignore */
      }
    })
    return () => subscription.unsubscribe()
  }, [isNew, draftKey, editable, defaults, form])

  const clearDraft = React.useCallback((): void => {
    // After a successful submit we navigate to the show page, but the
    // component might be reused if the user clicks "back" or follows a
    // Create link again. Clearing the init flag forces the next /new visit
    // to fall back to defaults instead of retaining the just-submitted
    // values.
    newFormInitForRef.current = undefined
    // Stop persisting until the next new-form init — post-submit re-renders
    // must not resurrect the draft we're about to remove.
    draftPersistDisabledRef.current = true
    if (!draftKey || typeof window === 'undefined') return
    try {
      window.localStorage.removeItem(draftKey)
    } catch {
      /* ignore */
    }
  }, [draftKey])

  const [versionConflict, setVersionConflict] = React.useState(false)
  const [submitError, setSubmitError] = React.useState<string | null>(null)
  const [aiFillOpen, setAiFillOpen] = React.useState(false)

  // The `aiFill` feature plugin (packages/feature-ai-fill) registers a
  // resource-scoped action whose `custom.aiFill === true` flag tells us
  // the resource opts in. Absent the action, the button is hidden.
  // Detect the aiFill plugin by the `custom.aiFill === true` marker, not by
  // action name, so renaming the action in the future can't silently break this.
  const aiFillEnabled = React.useMemo(
    () =>
      Boolean(
        resource?.actions.find(
          (a) => (a.custom as { aiFill?: boolean } | undefined)?.aiFill === true,
        ),
      ),
    [resource],
  )

  const applyAiFillValues = React.useCallback(
    (values: Record<string, unknown>): void => {
      // Snapshot the current values of the fields that will be overwritten so
      // the user can undo with a single toast action. Only fields we actually
      // applied are snapshotted — fields skipped due to unknown path or
      // failed coercion must not be "undone" to undefined.
      const known = new Map(editable.map((p) => [p.path, p]))
      const snapshot: Record<string, unknown> = {}
      const current = form.getValues()
      const applied: Array<[string, unknown]> = []
      for (const [path, value] of Object.entries(values)) {
        const property = known.get(path)
        if (!property) continue
        const coerced = coerceAiFillValue(property, value)
        if (coerced === undefined) continue
        applied.push([path, coerced])
        snapshot[path] = current[path]
      }

      for (const [path, value] of applied) {
        // shouldValidate: true so any value the model returned that does not
        // pass the form schema is highlighted to the user immediately rather
        // than discovered on submit.
        form.setValue(path, value as never, { shouldDirty: true, shouldValidate: true })
      }

      if (applied.length === 0) {
        notify.error({ key: 'aiFill:noValues' })
        return
      }

      // Offer a quick undo via a bottom-center toast — same pattern as draft restore.
      notify.raw(t('aiFill:applied', { count: applied.length }), {
        position: 'bottom-center',
        duration: 8000,
        action: {
          label: t('common:undoDraftRestore'),
          onClick: () => {
            for (const [path, prev] of Object.entries(snapshot)) {
              form.setValue(path, prev as never, { shouldDirty: true, shouldValidate: true })
            }
          },
        },
      })
    },
    [editable, form, notify, t],
  )

  const onSubmit: SubmitHandler<FormValues> = async (values) => {
    setSubmitError(null)
    setVersionConflict(false)
    try {
      const result = isNew
        ? await create.mutateAsync(values)
        : await update.mutateAsync({
            id: recordId!,
            payload: values,
            expectedVersion: editingVersion.current,
          })
      // Field-level errors come back as 200 with `record.errors`.
      const errors = result.record.errors as Record<string, { message?: string } | string>
      if (errors && Object.keys(errors).length > 0) {
        for (const [path, err] of Object.entries(errors)) {
          const message = typeof err === 'string' ? err : (err?.message ?? t('common:invalidValue'))
          form.setError(path, { type: 'server', message })
        }
        if (result.record.baseError) {
          setSubmitError(String(result.record.baseError))
        }
        notify.error({ key: 'toast:validationFailed' })
        return
      }
      // Successful submit — drop the saved draft so we don't restore it on
      // the next visit to the new-form route.
      if (isNew) clearDraft()
      notify.success({ key: isNew ? 'toast:created' : 'toast:saved' })
      // The saved record carries its own action verdict; a principal allowed
      // to write but not to read the detail page goes back to the list.
      navigate(
        isRecordActionAllowed('show', resource, result.record)
          ? { name: 'show', resourceId, recordId: String(result.record.id) }
          : { name: 'list', resourceId },
      )
    } catch (err) {
      if (
        err instanceof AdminApiError &&
        err.status === 409 &&
        parseApiError(err).message === 'record:versionConflict'
      ) {
        setVersionConflict(true)
        setSubmitError(t('record:versionConflict'))
        return
      }
      const { message: apiMessage } = parseApiError(err)
      const message = apiMessage === 'common:uploadExpired' ? t('common:uploadExpired') : apiMessage
      setSubmitError(message)
      notify.error(
        { key: isNew ? 'toast:createFailed' : 'toast:saveFailed' },
        { description: message },
      )
    }
  }

  const onInvalid = (): void => {
    notify.error({ key: 'toast:validationFailed' })
  }

  const handleDelete = async (): Promise<void> => {
    if (!recordId) return
    const ok = await dialogs.confirm({
      title: t('common:confirmDelete'),
      confirmLabel: t('common:delete'),
      destructive: true,
    })
    if (!ok) return
    await remove.mutateAsync(recordId)
    navigate({ name: 'list', resourceId })
  }

  // While editing an existing record, block submit/delete until the record
  // has been hydrated. Otherwise the form submits with empty defaults and
  // wipes server-side fields (e.g. enums coerce '' → null).
  const isHydrating = !isNew && (existing.isLoading || hydratedRecordIdRef.current !== recordId)

  // ── Access ──
  // The server prunes `resource.actions` (and each record's `recordActions`)
  // down to what this principal may actually invoke, so these answer "would
  // the click succeed?" rather than "does the feature exist?". The page is
  // reachable by deep link, so a denied `new`/`edit` replaces the form
  // outright instead of just disabling submit — an editable form that 403s on
  // save is worse than an honest notice.
  const loadedRecord = existing.data?.record
  const canSubmit = isNew
    ? isActionAllowedForResource('new', resource)
    : isRecordActionAllowed('edit', resource, loadedRecord)
  const canDelete = !isNew && isRecordActionAllowed('delete', resource, loadedRecord)
  const canShow = !isNew && isRecordActionAllowed('show', resource, loadedRecord)

  // ── Keyboard shortcuts ──
  // Ctrl/Cmd+S submits the form. Submit-on-Ctrl+S works even when focus is
  // in an input — that's the standard "save" gesture across editors.
  useHotkey(
    'mod+s',
    () => {
      if (form.formState.isSubmitting || isHydrating) return
      void form.handleSubmit(onSubmit, onInvalid)()
    },
    {
      // Hooks run before the forbidden card returns, so the listener outlives
      // the form it belongs to: without `canSubmit` here, mod+s on a denied
      // deep link still fires the mutation the card exists to prevent.
      enabled: editable.length > 0 && canSubmit,
      description: isNew ? t('common:create') : t('common:save'),
    },
  )

  if (!resource) return <div className="p-6">{t('common:loading')}</div>

  // Dead ends, both rendered as the same card: nothing to edit (the record
  // failed to load) or nothing this admin may do here (the action is not in
  // the principal's advertised set).
  const blocked = !isNew && existing.isError
  if (blocked || !canSubmit) {
    const { status, message } = blocked
      ? parseApiError(existing.error)
      : { status: 403, message: '' }
    const title =
      status === 404
        ? t('errors:notFound')
        : status === 403
          ? t('errors:forbidden')
          : t('errors:server')
    return (
      <div className="flex min-h-full flex-col gap-4">
        <PageBreadcrumbs
          items={[
            homeCrumb(t('common:home')),
            { label: resource.name, to: { name: 'list', resourceId } },
            { label: isNew ? t('common:new') : (recordId ?? '') },
          ]}
        />
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-3">
            <CardTitle className="truncate">
              {isNew
                ? t('common:newRecord', { name: resource.name })
                : `${resource.name} #${recordId}`}
            </CardTitle>
            <Link to={{ name: 'list', resourceId }}>
              <Button variant="ghost" size="sm">
                {t('common:back')}
              </Button>
            </Link>
          </CardHeader>
          <CardContent>
            <Alert variant="destructive">
              <AlertCircle />
              <AlertTitle>{title}</AlertTitle>
              {message && <AlertDescription>{message}</AlertDescription>}
            </Alert>
          </CardContent>
        </Card>
      </div>
    )
  }

  const modLabel = getModKeyLabel()

  const recordLabel = existing.data?.record.title || recordId
  const crumbs: BreadcrumbItemSpec[] = [
    homeCrumb(t('common:home')),
    { label: resource.name, to: { name: 'list', resourceId } },
    ...(isNew
      ? [{ label: t('common:new') }]
      : [
          // Only a link when the show page is actually open to this admin.
          canShow
            ? {
                label: recordLabel ?? '',
                to: { name: 'show' as const, resourceId, recordId: recordId! },
              }
            : { label: recordLabel ?? '' },
          { label: t('common:edit') },
        ]),
  ]

  return (
    <div className="flex min-h-full flex-col gap-4">
      <PageBreadcrumbs items={crumbs} />
      <Card className="flex-1">
        <CardHeader className="flex flex-row items-center justify-between gap-3">
          <CardTitle className="truncate">
            {isNew
              ? t('common:newRecord', { name: resource.name })
              : t('common:editRecord', { name: resource.name, id: recordId ?? '' })}
          </CardTitle>
          <div className="flex shrink-0 gap-2">
            {aiFillEnabled && editable.length > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={form.formState.isSubmitting || isHydrating}
                onClick={() => setAiFillOpen(true)}
              >
                <Sparkles className="size-4" />
                <span className="hidden sm:inline">{t('aiFill:button')}</span>
              </Button>
            )}
            {!isNew && (
              <>
                {features.history && (
                  <RevisionsButton resourceId={resourceId} recordId={recordId!} />
                )}
                {canShow && (
                  <Link to={{ name: 'show', resourceId, recordId: recordId! }}>
                    <Button variant="outline" size="sm" aria-label={t('common:show')}>
                      <Eye className="size-4" />
                      <span className="hidden sm:inline">{t('common:show')}</span>
                    </Button>
                  </Link>
                )}
                {canDelete && (
                  <Button
                    variant="destructive"
                    size="sm"
                    disabled={remove.isPending || form.formState.isSubmitting || isHydrating}
                    onClick={() => void handleDelete()}
                    aria-label={t('common:delete')}
                  >
                    <Trash2 className="size-4" />
                    <span className="hidden sm:inline">{t('common:delete')}</span>
                  </Button>
                )}
              </>
            )}
          </div>
        </CardHeader>
        <Form {...form}>
          <form id="edit-record-form" onSubmit={form.handleSubmit(onSubmit, onInvalid)}>
            <CardContent className="gap-4 pb-6 [column-fill:_balance] md:columns-2">
              {editable.length === 0 ? (
                <Empty className="md:[column-span:_all]">
                  <EmptyHeader>
                    <EmptyMedia>
                      <AlertCircle aria-hidden="true" />
                    </EmptyMedia>
                    <EmptyTitle>{t('errors:noEditableProperties')}</EmptyTitle>
                  </EmptyHeader>
                </Empty>
              ) : (
                editable.map((property) => (
                  <ConditionalField key={property.path} control={form.control} property={property}>
                    <RecordFormField
                      control={form.control}
                      property={property}
                      disabled={form.formState.isSubmitting}
                      resourceId={resourceId}
                      recordId={recordId}
                    />
                  </ConditionalField>
                ))
              )}
            </CardContent>
          </form>
        </Form>
      </Card>
      {/* Sticky action bar — sibling of Card, same pattern as the list-page
          paginator. Pinned to the viewport bottom while the user scrolls.
          `form="edit-record-form"` ties the submit button to the <form> above
          even though it's not a descendant of that element. */}
      {aiFillOpen && (
        <AiFillDialog
          resourceId={resourceId}
          onClose={() => setAiFillOpen(false)}
          onFilled={applyAiFillValues}
        />
      )}
      {editable.length > 0 && (
        <div className="sticky bottom-0 -mb-px z-20 -mx-2 border-t border-border bg-card px-2 py-3 pr-14 sm:-mx-6 sm:px-6 sm:pr-16">
          <div className="flex items-center justify-between">
            <div>
              {versionConflict && recordId && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={async () => {
                    try {
                      const { record } = await client.show(resourceId, recordId, { refresh: true })
                      form.reset(
                        Object.fromEntries(
                          editable.map((property) => {
                            const value = record.params[property.path]
                            return [
                              property.path,
                              property.type === 'boolean'
                                ? Boolean(value)
                                : (value ?? defaultValueFor(property)),
                            ]
                          }),
                        ),
                      )
                      editingVersion.current = record.version
                      setVersionConflict(false)
                      setSubmitError(null)
                    } catch {
                      notify.error({ key: 'toast:saveFailed' })
                    }
                  }}
                >
                  {t('record:reloadVersion')}
                </Button>
              )}
              {submitError && <span className="text-sm text-destructive">{submitError}</span>}
            </div>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() =>
                  navigate(
                    isNew || !canShow
                      ? { name: 'list', resourceId }
                      : { name: 'show', resourceId, recordId: recordId! },
                  )
                }
                aria-label={t('common:cancel')}
              >
                <X className="size-4" />
                <span className="hidden sm:inline">{t('common:cancel')}</span>
              </Button>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="submit"
                    form="edit-record-form"
                    disabled={form.formState.isSubmitting || isHydrating}
                    aria-label={isNew ? t('common:create') : t('common:save')}
                  >
                    {isNew ? <Plus className="size-4" /> : <Save className="size-4" />}
                    <span className="hidden sm:inline">
                      {isNew ? t('common:create') : t('common:save')}
                    </span>
                  </Button>
                </TooltipTrigger>
                <TooltipContent className="flex items-center gap-1.5">
                  <span>{isNew ? t('common:create') : t('common:save')}</span>
                  <span className="inline-flex items-center gap-0.5">
                    <Kbd>{modLabel}</Kbd>
                    <span className="text-muted-foreground">+</span>
                    <Kbd>S</Kbd>
                  </span>
                </TooltipContent>
              </Tooltip>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// ── ConditionalField ──────────────────────────────────────────────────────────
// Wraps a FormField with `showWhen` evaluation. Subscribes only to the named
// control field via `useWatch` so unrelated form changes do not re-render the
// branch. When the rule does not match, the entire FormField subtree (label,
// editor, description, error) is unmounted — and crucially, the schema's
// matching `superRefine` skips required/format checks for the same field, so
// hidden branches cannot block submission.

interface ConditionalFieldProps {
  control: Control<FormValues>
  property: PropertyJSON
  children: React.ReactNode
}

function ConditionalField({
  control,
  property,
  children,
}: ConditionalFieldProps): React.ReactElement | null {
  const rule = property.showWhen
  // useWatch with `name: undefined` would subscribe to every field, defeating
  // the purpose. Always pass a string when there's no rule we still want a
  // stable hook order, so we subscribe to the property's own path.
  const watched = useWatch({ control, name: rule?.field ?? property.path })
  if (!rule) return <>{children}</>
  const visible = evaluateShowWhen(rule, { [rule.field]: watched })
  if (!visible) return null
  return <>{children}</>
}

// Cheap structural equality for form values. Empty-ish primitives are treated
// as equal (`''` ≈ `null` ≈ `undefined`) so the persistence watcher does not
// store a draft for an untouched form whose defaults happen to be `''` vs
// `undefined`. Falls back to JSON stringify for objects/arrays.
function valuesEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true
  const aEmpty = a == null || a === ''
  const bEmpty = b == null || b === ''
  if (aEmpty && bEmpty) return true
  if (aEmpty || bEmpty) return false
  if (typeof a !== typeof b) return false
  if (typeof a === 'object') {
    try {
      return JSON.stringify(a) === JSON.stringify(b)
    } catch {
      return false
    }
  }
  return false
}
