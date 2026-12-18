import type { CalendarWindow, FilterMap, ResourceViews } from '@modern-admin/core'

// Wire-shape mirror of `ResourceDecorator#toJSON()` and friends. We re-declare
// rather than re-import so the React bundle doesn't drag in the full core
// (which references Node-only deps in a few corners).

export type View = 'list' | 'show' | 'new' | 'edit' | 'filter'
type LegacyView = Exclude<View, 'new'>

/**
 * Mirror of `core` `ShowWhen` — declarative rule that conditionally hides a
 * field on the edit form based on the current value of another form field.
 * Operators combine with OR semantics; `defaultWhenEmpty` triggers when the
 * control field is null / undefined / ''.
 */
export interface ShowWhenSpec {
  field: string
  equals?: unknown
  notEquals?: unknown
  in?: unknown[]
  notIn?: unknown[]
  isEmpty?: boolean
  defaultWhenEmpty?: boolean
}

/**
 * Mirror of `core` `KeyValueField` — declares one row in the key-value
 * editor used as a friendly alternative to the raw JSON editor.
 */
export interface KeyValueFieldSpec {
  key: string
  label?: string
  type?: 'string' | 'number' | 'boolean' | 'textarea' | 'select' | 'autocomplete'
  description?: string
  placeholder?: string
  isRequired?: boolean
  availableValues?: ReadonlyArray<string | { value: string; label: string }>
  /** For `type: 'autocomplete'`: pull dynamic suggestions from another resource. */
  suggestionsResource?: string
  /** Path of the field on `suggestionsResource` to project. */
  suggestionsField?: string
}

export interface PropertyJSON {
  path: string
  label: string
  type: string
  isId: boolean
  isSortable: boolean
  isRequired: boolean
  isDisabled: boolean
  isArray: boolean
  reference: string | null
  availableValues: Array<{ value: string; label: string }> | null
  components:
    { list?: string; edit?: string; show?: string; filter?: string } | Record<string, string>
  /** `new` is optional so a newer SPA remains compatible with older servers. */
  visibility: Record<LegacyView, boolean> & Partial<Record<'new', boolean>>
  position: number
  description?: string
  showWhen?: ShowWhenSpec
  keyValueFields?: KeyValueFieldSpec[]
  custom: Record<string, unknown>
}

export interface ActionGroup {
  name: string
  icon?: string
}

export interface ActionDescriptor {
  name: string
  actionType: 'resource' | 'record' | 'bulk'
  resourceId: string
  nesting?: ActionGroup[]
  guard?: string
  component?: string | null
  custom?: Record<string, unknown>
}

export interface RelatedResource {
  resourceId: string
  /** Scalar FK path, including chains such as `postId.authorId`. */
  foreignKey: string
  /** Literal/metadata-translated label or an i18n dictionary key. */
  label?: string
}

export interface ResourceJSON {
  id: string
  name: string
  navigation: { name?: string; icon?: string; group?: string } | null
  relatedResources?: RelatedResource[]
  /** Master switch for the show-page "Related records" section. When
   *  explicitly `false`, the whole block is hidden. Defaults to shown. */
  showRelatedResources?: boolean
  recycleBin?: true
  properties: PropertyJSON[]
  /**
   * Per-view ordered property paths — the backend's single source of truth for
   * column/field order and visibility (honours `listProperties`/`position`).
   * Resolved against `properties` by `visibleRecordProperties`. Optional so the
   * SPA still renders (falling back to `properties` order filtered by
   * `visibility`) against older API servers that don't emit it.
   */
  propertyOrder?: Record<LegacyView, string[]> & Partial<Record<'new', string[]>>
  views?: ResourceViews
  actions: ActionDescriptor[]
}

export interface CurrentUser {
  id: string
  email?: string
  name?: string
  role?: string
  avatarUrl?: string
  [claim: string]: unknown
}

export interface AdminSession {
  user: CurrentUser
  organizations?: { id: string; name: string }[]
  organizationId?: string
}

/**
 * Mirror of `core` `AdminFeatures`. Each flag is `true` iff the
 * corresponding backend subsystem is wired and ready. The SPA uses these
 * to hide UI surfaces (audit-log link, settings sections, revisions
 * button, AI assistant widget) for features the host hasn't enabled.
 */
export interface AdminFeatures {
  auditLog: boolean
  history: boolean
  webhooks: boolean
  apiKeys: boolean
  aiAssistant: boolean
  mediaGeneration: boolean
  /** Realtime WS gateway is mounted — the SPA live-invalidates its cache. */
  realtime: boolean
  cache: boolean
  savedViews: boolean
  csvImportResources?: string[]
  backgroundExport?: boolean
  bulkEditResources?: string[]
  activity?: boolean
  analyticsAlerts?: boolean
}

const ALL_FEATURES_OFF: AdminFeatures = {
  auditLog: false,
  history: false,
  webhooks: false,
  apiKeys: false,
  aiAssistant: false,
  mediaGeneration: false,
  realtime: false,
  cache: false,
  savedViews: false,
}

/** Defensive resolver for older API servers that don't yet surface
 *  `features` in their `/admin/api/config` payload — every flag falls back
 *  to `false`, so optional surfaces stay hidden until the backend opts in. */
export const resolveFeatures = (raw?: Partial<AdminFeatures>): AdminFeatures => ({
  ...ALL_FEATURES_OFF,
  ...(raw ?? {}),
})

/**
 * Client-side branding overrides: what to call the panel and which mark to
 * show, applied on the sidebar header, the loading splash, and the login
 * screen. Supplied by the host through `AdminAppProps.brand` (the standalone
 * bundle forwards `window.__MODERN_ADMIN__.brand`).
 *
 * Takes precedence over the server's `AdminConfig.branding.companyName`,
 * which in turn takes precedence over the `common:appName` translation.
 */
export interface AdminBrand {
  /** Product name shown in the sidebar header, splash, and login screen. */
  title?: string
  /** Logo image URL, rendered in place of the built-in database mark. */
  logoUrl?: string
}

export interface AdminConfig {
  rootPath: string
  rolesResourceId?: string
  /** Server-side product name from `ModernAdminOptions.branding`. */
  branding?: { companyName?: string }
  auth: Record<string, unknown>
  resources: ResourceJSON[]
  features?: Partial<AdminFeatures>
}

export interface RecordJSON {
  version?: string
  id: string
  title: string
  params: Record<string, unknown>
  populated: Record<string, unknown>
  errors: Record<string, unknown>
  baseError: unknown | null
  /**
   * Record-scoped actions this row offers, with the server's `isVisible` /
   * `isAccessible` already resolved against it. `ResourceJSON.actions` lists
   * every record action the resource declares; this narrows it per row.
   *
   * Absent when the record did not come through `ModernAdmin.invoke()` (or
   * from a server predating the field) — treat that as "no opinion" and
   * render everything, never as "nothing is allowed".
   */
  recordActions?: string[]
}

export interface ListResponse {
  records: RecordJSON[]
  meta: {
    total: number
    page: number
    perPage: number
    sortBy?: string
    direction?: 'asc' | 'desc'
  }
}

export interface RecordResponse {
  record: RecordJSON
}

/** Generic response from a custom action invocation (record / bulk / resource). */
export interface CustomActionResponse {
  record?: RecordJSON
  records?: RecordJSON[]
  notice?: { message: string; type: 'success' | 'info' | 'error' | 'warning' }
  redirectUrl?: string
  [key: string]: unknown
}

/**
 * Props handed to a custom action component — the component named by
 * `Action.component` and registered on the `ComponentLoader`.
 *
 * The component owns its own form state and calls `invoke(payload)` when the
 * operator submits; everything else (priming GET, notice toasts, cache
 * invalidation, dismissal) is handled by the host page/dialog.
 */
export interface ActionComponentProps {
  action: ActionDescriptor
  resource: ResourceJSON
  resourceId: string
  /** Record id for `actionType: 'record'` actions; absent for resource ones. */
  recordId?: string
  /** Loaded record for `actionType: 'record'` actions. */
  record?: RecordJSON
  /** Selected ids for `actionType: 'bulk'` actions. */
  recordIds?: string[]
  /**
   * Selected records for `actionType: 'bulk'` actions — populated only when
   * the priming response returned them (the handler's `context.records` is
   * loaded for bulk GETs, so returning `{ records }` from the `get` branch
   * is all it takes). The host does not fetch them separately.
   */
  records?: RecordJSON[]
  /** Response of the priming request (handler ran with `method: 'get'`). */
  data?: CustomActionResponse
  /** Priming request still in flight. */
  loading: boolean
  /** Priming request failed. */
  error?: Error
  /** POST the action. Resolves with the handler's response; rejects on HTTP
   *  error. The host already surfaces `notice` as a toast either way. */
  invoke(payload?: Record<string, unknown>): Promise<CustomActionResponse>
  /** An `invoke()` is in flight. */
  submitting: boolean
  /** Dismiss the action — navigates back in page mode, closes the dialog in
   *  `custom.showAs: 'dialog'` mode. */
  close(): void
}

export interface ListQuery {
  page?: number
  perPage?: number
  sortBy?: string
  direction?: 'asc' | 'desc'
  filters?: FilterMap
  presentation?: 'kanban' | 'calendar'
  calendarWindow?: CalendarWindow
}

/**
 * Props contract for a property **display** component. Shared between the
 * built-in `PropertyDisplay` and any custom property extension registered
 * via `registerPropertyExtension`.
 */
export interface PropertyDisplayProps {
  property: PropertyJSON
  value: unknown
  view?: 'list' | 'show'
  /** The record's `populated` map (pre-fetched reference titles). */
  populated?: Record<string, unknown>
}

/**
 * Props contract for a property **editor** component. Shared between the
 * built-in `PropertyEditor` and any custom property extension registered
 * via `registerPropertyExtension`.
 */
export interface PropertyEditorProps {
  property: PropertyJSON
  value: unknown
  onChange(next: unknown): void
  disabled?: boolean
  /** Required for `type: 'file'` properties to route uploads correctly. */
  resourceId?: string
  /** Existing record whose edit permissions apply when browsing the media library. */
  recordId?: string
  /**
   * `id` of the editor's focusable control. Record forms pass the field name
   * here so the `<FieldLabel htmlFor=…>` above actually resolves — without it
   * no field on the edit screen has an accessible name.
   *
   * Custom editors registered through the extension registry should forward
   * it (plus the three ARIA props below) to whatever element they render.
   */
  id?: string
  /** Id of the error/description element, forwarded as `aria-describedby`. */
  describedBy?: string
  /** Whether the field currently fails validation — sets `aria-invalid`. */
  invalid?: boolean
  /** Whether the field is required — sets `aria-required`. */
  required?: boolean
  /**
   * Receives the editor's focus target (a DOM control, or a handle with a
   * `focus()` method for composite editors). Record forms pass
   * react-hook-form's `field.ref` here so a failed submit focuses the first
   * invalid field. Custom editors should forward it to their main control.
   */
  ref?: React.RefCallback<unknown>
}
