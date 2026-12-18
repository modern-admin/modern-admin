// Tiny `fetch` wrapper aimed at the @modern-admin/nest REST surface. We avoid
// pulling axios — the host browser already has fetch, and TanStack Query gives
// us retry/dedup/caching anyway.

import type {
  AssistantAnswer,
  AssistantPresentation,
  AggregationOpName,
  AggregationStep,
  DashboardBlob,
  CsvImportInput,
  ActivitySnapshot,
  AlertRuleInput,
  AnalyticsAlertsSnapshot,
  BulkEditInput,
  BulkEditJob,
  BulkEditOutcome,
  BulkEditPreview,
  CsvImportOptionsResponse,
  CsvImportRowResult,
  DataExportInput,
  DataExportJob,
  FilterMap,
  RolePermissions,
  SavedView,
  SavedViewInput,
  SavedViewsResponse,
  MediaGenerationCatalogModel,
  MediaGenerationFileType,
} from '@modern-admin/core'
import { appendFilterQuery } from './filter-query.js'
import type {
  AdminConfig,
  CustomActionResponse,
  ListQuery,
  ListResponse,
  RecordResponse,
} from './types.js'

export interface AuthUiProps {
  /** Enabled OAuth provider ids, e.g. ['google', 'github']. */
  providers: string[]
  /** Display names supplied by server configuration, keyed by provider id. */
  providerLabels?: Record<string, string>
  emailAndPassword: boolean
}

interface StoredDemoSession {
  email: string
  password: string
}

const DEFAULT_DEMO_SESSION_STORAGE_KEY = 'modern-admin:demo-session:v1'

export interface AdminClientOptions {
  /** Absolute base URL of the API, e.g. http://localhost:3001 — defaults to same-origin. */
  baseUrl?: string
  /** Send credentials with every request (cookies for Better Auth sessions). */
  credentials?: RequestCredentials
  /** Optional global headers (auth tokens, CSRF). */
  headers?: Record<string, string>
  persistDemoSession?: boolean
  demoSessionStorageKey?: string
  /**
   * Path under which the host mounts Better Auth's Node handler
   * (`toNodeHandler(auth)`) AND configures `betterAuth({ basePath })`.
   * Drives the sign-in / sign-out endpoints — defaults to
   * `/admin/api/auth`, matching the canonical CLI scaffold. Override only
   * if the host mounts Better Auth elsewhere; pass *without* a trailing
   * slash, e.g. `'/api/auth'` (Better Auth's own default).
   */
  authBasePath?: string
  /** Override individual auth routes for providers that do not use Better Auth's URL shape. */
  authPaths?: Partial<AdminAuthPaths>
  /** Injectable request function for tests, non-browser runtimes, and custom transports. */
  fetchImpl?: AdminFetch
  /** Injectable session storage. Pass `null` to disable browser storage access. */
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null
  /** Resolve the current browser URL for OAuth callbacks. */
  getCurrentUrl?: () => string
  /** Navigate to an OAuth redirect URL. */
  navigate?: (url: string) => void
}

const DEFAULT_AUTH_BASE_PATH = '/admin/api/auth'

export interface AdminAuthPaths {
  emailSignIn: string
  socialSignIn: string
  signOut: string
}

export type AdminFetch = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>

const defaultStorage = (): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null => {
  if (typeof window === 'undefined') return null
  try {
    return window.localStorage
  } catch {
    return null
  }
}

const buildQuery = (query?: ListQuery): string => {
  if (!query) return ''
  const params = new URLSearchParams()
  if (query.page != null) params.set('page', String(query.page))
  if (query.perPage != null) params.set('perPage', String(query.perPage))
  if (query.sortBy) params.set('sortBy', query.sortBy)
  if (query.direction) params.set('direction', query.direction)
  if (query.filters) appendFilterQuery(params, query.filters)
  if (query.presentation) params.set('presentation', query.presentation)
  if (query.calendarWindow) {
    params.set('calendarWindow[from]', query.calendarWindow.from)
    params.set('calendarWindow[until]', query.calendarWindow.until)
  }
  const qs = params.toString()
  return qs ? `?${qs}` : ''
}

export interface PermissionMatrixResource {
  id: string
  name: string
  actions: string[]
}

export interface RolePreviewInput {
  roleId?: string
  roleName: string
  resourceId: string
  recordId?: string
  permissions: RolePermissions
}

export type RolePreviewResult = Record<string, 'allowed' | 'denied' | 'needsRecord' | 'unavailable'>

/** Transport-facing contract consumed by the React context and hooks. */
export interface IAdminClient {
  readonly apiBaseUrl: string
  config(): Promise<AdminConfig>
  me(): Promise<import('./types.js').AdminSession>
  /** Change the organization selected by the current browser tab. */
  selectOrganization?(id: string): void
  login(email: string, password: string): Promise<void>
  getAuthUiProps(): Promise<AuthUiProps>
  loginSocial(provider: string, callbackUrl?: string): Promise<void>
  logout(options?: { callbackURL?: string }): Promise<void>
  list(
    resourceId: string,
    query?: ListQuery,
    options?: { refresh?: boolean },
  ): Promise<ListResponse>
  show(
    resourceId: string,
    recordId: string,
    options?: { refresh?: boolean },
  ): Promise<RecordResponse>
  create(resourceId: string, payload: Record<string, unknown>): Promise<RecordResponse>
  update(
    resourceId: string,
    recordId: string,
    payload: Record<string, unknown>,
    expectedVersion?: string,
  ): Promise<RecordResponse>
  delete(resourceId: string, recordId: string): Promise<void>
  bulkDelete(resourceId: string, recordIds: ReadonlyArray<string>): Promise<unknown>
  distinctValues(
    resourceId: string,
    field: string,
    options?: { search?: string; limit?: number },
  ): Promise<{ values: string[]; hasMore: boolean }>
  search(resourceId: string, query: string): Promise<ListResponse>
  globalSearch(
    query: string,
    perResourceLimit?: number,
    options?: { signal?: AbortSignal },
  ): Promise<GlobalSearchResponse>
  fetchRecordAction(
    resourceId: string,
    recordId: string,
    actionName: string,
    query?: Record<string, string>,
  ): Promise<CustomActionResponse>
  fetchResourceAction(
    resourceId: string,
    actionName: string,
    query?: Record<string, string>,
  ): Promise<CustomActionResponse>
  invokeRecordAction(
    resourceId: string,
    recordId: string,
    actionName: string,
    payload?: Record<string, unknown>,
  ): Promise<CustomActionResponse>
  invokeBulkAction(
    resourceId: string,
    actionName: string,
    recordIds: ReadonlyArray<string>,
    payload?: Record<string, unknown>,
  ): Promise<CustomActionResponse>
  invokeResourceAction(
    resourceId: string,
    actionName: string,
    payload?: Record<string, unknown>,
  ): Promise<CustomActionResponse>
  bulkEdit?: {
    fields(resourceId: string): Promise<{ fields: string[]; guard?: string }>
    preview(resourceId: string, input: BulkEditInput): Promise<BulkEditPreview>
    start(resourceId: string, id: string): Promise<{ id: string }>
    jobs(resourceId: string): Promise<{ jobs: BulkEditJob[] }>
    cancel(resourceId: string, id: string): Promise<BulkEditJob>
    retry(resourceId: string, id: string): Promise<{ id: string }>
    report(
      resourceId: string,
      id: string,
    ): Promise<{ rows: Array<{ id: string; outcome: BulkEditOutcome }> }>
  }
  csvImportOptions?(resourceId: string): Promise<CsvImportOptionsResponse>
  csvImport?(
    resourceId: string,
    operation: 'preview' | 'apply',
    input: CsvImportInput,
  ): Promise<{ rows: CsvImportRowResult[] }>
  activity?(): Promise<ActivitySnapshot>
  markActivityRead?(items: Array<{ id: string; at: number }>): Promise<void>
  analyticsAlerts?(): Promise<AnalyticsAlertsSnapshot>
  saveAnalyticsAlert?(input: AlertRuleInput, id?: string): Promise<{ id: string }>
  removeAnalyticsAlert?(id: string): Promise<void>
  startExport?(resourceId: string, input: DataExportInput): Promise<{ id: string }>
  listExports?(resourceId: string): Promise<{ jobs: DataExportJob[] }>
  cancelExport?(resourceId: string, id: string): Promise<DataExportJob>
  retryExport?(resourceId: string, id: string): Promise<{ id: string }>
  downloadExport?(resourceId: string, id: string): Promise<Blob>
  timeseries(query: TimeSeriesQuery): Promise<TimeSeriesResponse>
  listHistory(
    resourceId: string,
    recordId: string,
    query?: { limit?: number; offset?: number },
  ): Promise<HistoryListResponse>
  getHistoryRevision(
    resourceId: string,
    recordId: string,
    revisionId: string,
  ): Promise<HistoryRevisionResponse>
  revertHistoryRevision(
    resourceId: string,
    recordId: string,
    revisionId: string,
    body?: { reason?: string },
  ): Promise<RecordResponse>
  listAuditLog(query?: AuditLogQuery): Promise<AuditLogResponse>
  uploadFile(
    resourceId: string,
    field: string,
    file: File,
    options?: UploadFileOptions,
  ): Promise<UploadedFileInfo>
  uploadFiles(
    resourceId: string,
    field: string,
    files: ReadonlyArray<File>,
    options?: UploadFilesOptions,
  ): Promise<UploadedFileInfo[]>
  mediaLibrary?: MediaLibraryClient
  permissionMatrix?(roleId?: string): Promise<PermissionMatrixResource[]>
  previewRolePermissions?(input: RolePreviewInput): Promise<RolePreviewResult>
  savedViews?(resourceId: string): Promise<SavedViewsResponse>
  createSavedView?(
    resourceId: string,
    input: SavedViewInput & Pick<SavedView, 'visibility'>,
  ): Promise<SavedView>
  updateSavedView?(resourceId: string, view: SavedView, input: SavedViewInput): Promise<SavedView>
  deleteSavedView?(resourceId: string, view: SavedView): Promise<void>
  loadDashboard(): Promise<{ dashboard: DashboardBlob; revision?: string | null }>
  saveDashboard(
    dashboard: DashboardBlob,
    revision?: string,
  ): Promise<{ ok: boolean; revision?: string }>
  cacheStats(): Promise<CacheStatsResponse>
  resetCacheStats(): Promise<CacheStatsResponse>
  invalidateResourceCache(resourceId: string): Promise<{ ok: true }>
  listApiKeys(): Promise<{ keys: ApiKeyRecord[] }>
  createApiKey(payload: {
    name: string
    permissions: Record<string, string[]>
    expiresInDays?: number | null
  }): Promise<{ key: string; record: ApiKeyRecord }>
  updateApiKey(
    id: string,
    payload: {
      name?: string
      enabled?: boolean
      permissions?: Record<string, string[]>
      expiresInDays?: number | null
    },
  ): Promise<{ record: ApiKeyRecord }>
  deleteApiKey(id: string): Promise<{ success: true }>
  listWebhooks(): Promise<{ webhooks: WebhookRecord[] }>
  createWebhook(payload: WebhookInput): Promise<{ webhook: WebhookRecord }>
  updateWebhook(id: string, payload: Partial<WebhookInput>): Promise<{ webhook: WebhookRecord }>
  deleteWebhook(id: string): Promise<{ success: true }>
  listWebhookDeliveries(
    id: string,
    limit?: number,
  ): Promise<{ deliveries: WebhookDeliveryRecord[] }>
  testWebhook(id: string): Promise<{ success: true }>
  cancelUpload(resourceId: string, field: string, key: string): Promise<void>
  aiFillFromImage(
    resourceId: string,
    file: File,
    options?: { signal?: AbortSignal },
  ): Promise<AiFillResponse>
  getAiAssistantSettings(): Promise<AiAssistantSettings>
  updateAiAssistantSettings(payload: {
    enabled: boolean
    model: string
    apiKey?: string
    systemPrompt?: string
  }): Promise<AiAssistantSettings>
  sendAiAssistantChat(
    messages: AiAssistantChatMessage[],
    requestId?: string,
    locale?: string,
    conversationId?: string,
    clientContext?: AiClientContext,
    answer?: AssistantAnswer,
  ): Promise<AiAssistantChatEnqueueResponse>
  listAiAssistantChats(): Promise<AiAssistantChatHistoryItem[]>
  getAiAssistantTask(taskId: string): Promise<AiAssistantTask>
  reviewAssistantDashboard(
    taskId: string,
    action?: DashboardReviewAction,
  ): Promise<AiDashboardReview>
  getMediaGenerationSettings(): Promise<MediaGenerationSettings>
  updateMediaGenerationSettings(payload: {
    enabled: boolean
    apiKey?: string
  }): Promise<MediaGenerationSettings>
  getMediaGenerationCatalog(): Promise<MediaGenerationCatalogModel[]>
  createMediaGenerationTask(payload: CreateMediaGenerationTaskInput): Promise<MediaGenerationTask>
  getMediaGenerationTask(taskId: string): Promise<MediaGenerationTask>
  cancelMediaGenerationTask(taskId: string): Promise<MediaGenerationTask>
  applyMediaGenerationTask(
    taskId: string,
    payload: { fileIndex: number; replaceExisting?: boolean },
  ): Promise<MediaGenerationTask>
}

export class AdminClient implements IAdminClient {
  private readonly baseUrl: string
  private readonly credentials: RequestCredentials
  private readonly headers: Record<string, string>
  private readonly demoSessionStorageKey: string | null
  private readonly authBasePath: string
  private readonly signInPath: string
  private readonly socialSignInPath: string
  private readonly signOutPath: string
  private readonly fetchImpl: AdminFetch
  private readonly storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null
  private readonly getCurrentUrl: () => string
  private readonly navigate: (url: string) => void
  private readonly organizationKey: string
  private organizationId: string | null = null
  private demoSessionRestore: Promise<boolean> | null = null

  constructor(opts: AdminClientOptions = {}) {
    this.baseUrl = opts.baseUrl?.replace(/\/$/, '') ?? ''
    this.organizationKey = `modern-admin:organization:${this.baseUrl}`
    try {
      this.organizationId = globalThis.sessionStorage?.getItem(this.organizationKey) ?? null
    } catch {
      // Storage may be unavailable in embedded or private browser contexts.
    }
    this.credentials = opts.credentials ?? 'include'
    this.headers = opts.headers ?? {}
    this.demoSessionStorageKey = opts.persistDemoSession
      ? (opts.demoSessionStorageKey ?? DEFAULT_DEMO_SESSION_STORAGE_KEY)
      : null
    this.authBasePath = (opts.authBasePath ?? DEFAULT_AUTH_BASE_PATH).replace(/\/$/, '')
    this.signInPath = opts.authPaths?.emailSignIn ?? `${this.authBasePath}/sign-in/email`
    this.socialSignInPath = opts.authPaths?.socialSignIn ?? `${this.authBasePath}/sign-in/social`
    this.signOutPath = opts.authPaths?.signOut ?? `${this.authBasePath}/sign-out`
    this.fetchImpl = opts.fetchImpl ?? ((input, init) => globalThis.fetch(input, init))
    this.storage = opts.storage === undefined ? defaultStorage() : opts.storage
    this.getCurrentUrl =
      opts.getCurrentUrl ?? (() => (typeof window === 'undefined' ? '/' : window.location.href))
    this.navigate =
      opts.navigate ??
      ((url) => {
        if (typeof window !== 'undefined') window.location.href = url
      })
  }

  /** Base URL the client was configured with ('' = same-origin). The
   *  realtime bridge derives the WS endpoint from it. */
  get apiBaseUrl(): string {
    return this.baseUrl
  }

  selectOrganization(id: string): void {
    globalThis.sessionStorage.setItem(this.organizationKey, id)
  }

  private scopedHeaders(): Record<string, string> {
    return this.organizationId
      ? { ...this.headers, 'x-modern-admin-tenant': this.organizationId }
      : this.headers
  }

  private async requestOnce<T>(
    path: string,
    init: RequestInit = {},
    read?: (response: Response) => Promise<T>,
  ): Promise<T> {
    const res = await this.fetchImpl(`${this.baseUrl}${path}`, {
      credentials: this.credentials,
      ...init,
      headers: {
        ...(init.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
        ...this.scopedHeaders(),
        ...(init.headers as Record<string, string> | undefined),
      },
    })
    if (!res.ok) {
      const text = await res.text().catch(() => '')
      throw new AdminApiError(res.status, text || res.statusText)
    }
    if (res.status === 204) return undefined as T
    return read ? read(res) : ((await res.json()) as T)
  }

  private async request<T>(
    path: string,
    init: RequestInit = {},
    allowDemoRestore = true,
    read?: (response: Response) => Promise<T>,
  ): Promise<T> {
    try {
      return await this.requestOnce<T>(path, init, read)
    } catch (err) {
      const canRestore =
        allowDemoRestore &&
        err instanceof AdminApiError &&
        err.status === 401 &&
        path !== this.signInPath &&
        path !== this.signOutPath
      if (!canRestore) throw err
      const restored = await this.restoreDemoSession()
      if (!restored) throw err
      return this.requestOnce<T>(path, init, read)
    }
  }

  readonly bulkEdit: NonNullable<IAdminClient['bulkEdit']> = {
    fields: (resourceId) => this.request(this.bulkEditPath(resourceId, 'fields')),
    preview: (resourceId, input) =>
      this.request(this.bulkEditPath(resourceId, 'preview'), {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    start: (resourceId, id) =>
      this.request(this.bulkEditPath(resourceId, `jobs/${encodeURIComponent(id)}`), {
        method: 'POST',
      }),
    jobs: (resourceId) => this.request(this.bulkEditPath(resourceId, 'jobs')),
    cancel: (resourceId, id) =>
      this.request(this.bulkEditPath(resourceId, `jobs/${encodeURIComponent(id)}/cancel`), {
        method: 'POST',
      }),
    retry: (resourceId, id) =>
      this.request(this.bulkEditPath(resourceId, `jobs/${encodeURIComponent(id)}/retry`), {
        method: 'POST',
      }),
    report: (resourceId, id) =>
      this.request(this.bulkEditPath(resourceId, `jobs/${encodeURIComponent(id)}/report`)),
  }

  private bulkEditPath(resourceId: string, path: string) {
    return `/admin/api/data-transfer/${encodeURIComponent(resourceId)}/bulk-edit/${path}`
  }

  csvImportOptions(resourceId: string) {
    return this.request<CsvImportOptionsResponse>(
      `/admin/api/data-transfer/${encodeURIComponent(resourceId)}/import`,
    )
  }

  csvImport(resourceId: string, operation: 'preview' | 'apply', input: CsvImportInput) {
    return this.request<{ rows: CsvImportRowResult[] }>(
      `/admin/api/data-transfer/${encodeURIComponent(resourceId)}/import/${operation}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/vnd.modern-admin.csv+json' },
        body: JSON.stringify(input),
      },
    )
  }

  activity() {
    return this.request<ActivitySnapshot>('/admin/api/activity')
  }

  markActivityRead(items: Array<{ id: string; at: number }>) {
    return this.request<void>('/admin/api/activity/read', {
      method: 'POST',
      body: JSON.stringify({ items }),
    })
  }

  analyticsAlerts() {
    return this.request<AnalyticsAlertsSnapshot>('/admin/api/activity/alerts')
  }

  saveAnalyticsAlert(input: AlertRuleInput, id?: string) {
    const path = '/admin/api/activity/alerts' + (id ? `/${encodeURIComponent(id)}` : '')
    return this.request<{ id: string }>(path, {
      method: id ? 'PUT' : 'POST',
      body: JSON.stringify(input),
    })
  }

  removeAnalyticsAlert(id: string) {
    return this.request<void>(`/admin/api/activity/alerts/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    })
  }

  private exportPath(resourceId: string) {
    return `/admin/api/data-transfer/${encodeURIComponent(resourceId)}/exports`
  }

  startExport(resourceId: string, input: DataExportInput) {
    return this.request<{ id: string }>(this.exportPath(resourceId), {
      method: 'POST',
      body: JSON.stringify(input),
    })
  }

  listExports(resourceId: string) {
    return this.request<{ jobs: DataExportJob[] }>(this.exportPath(resourceId))
  }

  cancelExport(resourceId: string, id: string) {
    return this.request<DataExportJob>(
      `${this.exportPath(resourceId)}/${encodeURIComponent(id)}/cancel`,
      { method: 'POST' },
    )
  }

  retryExport(resourceId: string, id: string) {
    return this.request<{ id: string }>(
      `${this.exportPath(resourceId)}/${encodeURIComponent(id)}/retry`,
      { method: 'POST' },
    )
  }

  downloadExport(resourceId: string, id: string) {
    return this.request(
      `${this.exportPath(resourceId)}/${encodeURIComponent(id)}/download`,
      {},
      true,
      (response) => response.blob(),
    )
  }

  private readDemoSession(): StoredDemoSession | null {
    if (!this.demoSessionStorageKey || !this.storage) return null
    try {
      const raw = this.storage.getItem(this.demoSessionStorageKey)
      if (!raw) return null
      const parsed = JSON.parse(raw) as Partial<StoredDemoSession>
      if (typeof parsed.email !== 'string' || typeof parsed.password !== 'string') return null
      return { email: parsed.email, password: parsed.password }
    } catch {
      return null
    }
  }

  private writeDemoSession(session: StoredDemoSession): void {
    if (!this.demoSessionStorageKey || !this.storage) return
    try {
      this.storage.setItem(this.demoSessionStorageKey, JSON.stringify(session))
    } catch {
      return
    }
  }

  private clearDemoSession(): void {
    if (!this.demoSessionStorageKey || !this.storage) return
    try {
      this.storage.removeItem(this.demoSessionStorageKey)
    } catch {
      return
    }
  }

  private restoreDemoSession(): Promise<boolean> {
    const session = this.readDemoSession()
    if (!session) return Promise.resolve(false)
    if (this.demoSessionRestore) return this.demoSessionRestore

    this.demoSessionRestore = this.requestOnce<unknown>(this.signInPath, {
      method: 'POST',
      body: JSON.stringify(session),
    })
      .then(
        () => true,
        (error: unknown) => {
          if (isTransientAdminError(error)) throw error
          if (error instanceof AdminApiError && error.status === 401) this.clearDemoSession()
          return false
        },
      )
      .finally(() => {
        this.demoSessionRestore = null
      })
    return this.demoSessionRestore
  }

  config(): Promise<AdminConfig> {
    return this.request<AdminConfig>('/admin/api/config')
  }

  /** Resolve the current authenticated admin. Throws AdminApiError(401) when
   *  unauthenticated — callers should branch on that to render login. */
  me(): Promise<import('./types.js').AdminSession> {
    return this.request<import('./types.js').AdminSession>('/admin/api/auth/me')
  }

  /** Email/password login via the host-mounted Better Auth handler. The
   *  endpoint sets an http-only session cookie that subsequent requests
   *  rely on (`credentials: 'include'`). The audit-log entry is written
   *  server-side by Better Auth's `session.create.after` hook, which
   *  covers email/password, OAuth, passkey and api-key flows uniformly. */
  async login(email: string, password: string): Promise<void> {
    await this.request<unknown>(this.signInPath, {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    })
    this.writeDemoSession({ email, password })
  }

  /** Fetch public auth UI metadata: which social providers are enabled,
   *  whether email/password login is active. The endpoint is unauthenticated. */
  getAuthUiProps(): Promise<AuthUiProps> {
    return this.requestOnce<AuthUiProps>('/admin/api/auth/ui-props')
  }

  /** Initiate an OAuth social-login flow. Calls Better Auth's sign-in/social
   *  endpoint which returns a redirect URL, then navigates the browser there.
   *  `callbackUrl` defaults to the current page so the app re-checks auth
   *  after the provider redirects back. */
  async loginSocial(provider: string, callbackUrl?: string): Promise<void> {
    let resolved = callbackUrl ?? this.getCurrentUrl()
    // A retry after an OAuth error must return to a clean login URL.
    if (!callbackUrl) {
      const url = new URL(resolved, 'http://localhost')
      url.searchParams.delete('error')
      url.searchParams.delete('error_description')
      resolved = resolved.startsWith('/') ? `${url.pathname}${url.search}${url.hash}` : url.href
    }
    const data = await this.requestOnce<{ url?: string }>(this.socialSignInPath, {
      method: 'POST',
      body: JSON.stringify({ provider, callbackURL: resolved, errorCallbackURL: resolved }),
    })
    if (!data.url) throw new Error('Authentication provider did not return a redirect URL')
    this.navigate(data.url)
  }

  /** Sign the current session out. Better Auth's sign-out endpoint requires
   *  an explicit JSON body (even if empty) when Content-Type is JSON.
   *
   *  When the session came from an OIDC provider that supports RP-initiated
   *  logout, the response carries `{ url, redirect }` — the provider's
   *  end-session URL. Dropping it kills only the local session: the IdP
   *  still holds one, so the next social-login click signs straight back in
   *  without a prompt. The `Location` header Better Auth sets alongside it
   *  does nothing on a 200, so the navigation has to happen here.
   *
   *  `callbackURL` is forwarded as `post_logout_redirect_uri` and overrides
   *  the provider's configured one — omit it unless the host registered that
   *  exact URL with the IdP, or the provider will reject the logout. */
  async logout(options?: { callbackURL?: string }): Promise<void> {
    this.clearDemoSession()
    try {
      // Sign out the last cookie even if a background sign-in was already in flight.
      await this.demoSessionRestore?.catch(() => undefined)
      const result = await this.request<{ url?: string; redirect?: boolean }>(this.signOutPath, {
        method: 'POST',
        body: JSON.stringify(options?.callbackURL ? { callbackURL: options.callbackURL } : {}),
      })
      if (result?.url && result.redirect !== false) this.navigate(result.url)
    } finally {
      if (this.organizationId) {
        this.organizationId = null
        try {
          globalThis.sessionStorage?.removeItem(this.organizationKey)
        } catch {
          // The next session still has to verify membership on the server.
        }
      }
    }
  }

  /**
   * `options.refresh` turns the call into an explicit revalidation: the
   * browser cache is skipped and `Cache-Control: no-cache` tells the API
   * to read past *its* caches (HTTP + action layer) down to the database.
   * If the rows come back changed, the server drops the resource's cached
   * scopes as well. Used by the list view's refresh button; ordinary
   * navigation omits it so the caches keep doing their job.
   */
  list(
    resourceId: string,
    query?: ListQuery,
    options?: { refresh?: boolean },
  ): Promise<ListResponse> {
    return this.request<ListResponse>(
      `/admin/api/resources/${encodeURIComponent(resourceId)}/actions/list${buildQuery(query)}`,
      options?.refresh ? { cache: 'no-store', headers: { 'Cache-Control': 'no-cache' } } : {},
    )
  }

  show(
    resourceId: string,
    recordId: string,
    options?: { refresh?: boolean },
  ): Promise<RecordResponse> {
    return this.request<RecordResponse>(
      `/admin/api/resources/${encodeURIComponent(resourceId)}/records/${encodeURIComponent(recordId)}/actions/show`,
      options?.refresh ? { cache: 'no-store', headers: { 'Cache-Control': 'no-cache' } } : {},
    )
  }

  create(resourceId: string, payload: Record<string, unknown>): Promise<RecordResponse> {
    return this.request<RecordResponse>(
      `/admin/api/resources/${encodeURIComponent(resourceId)}/actions/new`,
      { method: 'POST', body: JSON.stringify(payload) },
    )
  }

  update(
    resourceId: string,
    recordId: string,
    payload: Record<string, unknown>,
    expectedVersion?: string,
  ): Promise<RecordResponse> {
    return this.request<RecordResponse>(
      `/admin/api/resources/${encodeURIComponent(resourceId)}/records/${encodeURIComponent(recordId)}/actions/edit`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
        ...(expectedVersion !== undefined
          ? { headers: { 'If-Match': `"${expectedVersion}"` } }
          : {}),
      },
    )
  }

  delete(resourceId: string, recordId: string): Promise<void> {
    return this.request<void>(
      `/admin/api/resources/${encodeURIComponent(resourceId)}/records/${encodeURIComponent(recordId)}/actions/delete`,
      { method: 'DELETE' },
    )
  }

  /** Bulk-delete a set of records via the resource's `bulkDelete` action. */
  bulkDelete(resourceId: string, recordIds: ReadonlyArray<string>): Promise<unknown> {
    return this.request<unknown>(
      `/admin/api/resources/${encodeURIComponent(resourceId)}/actions/bulkDelete`,
      { method: 'POST', body: JSON.stringify({ recordIds }) },
    )
  }

  /** Fetch distinct values for a field — used by the filter value picker.
   *  Returns `{ values, hasMore }`. */
  distinctValues(
    resourceId: string,
    field: string,
    options?: { search?: string; limit?: number },
  ): Promise<{ values: string[]; hasMore: boolean }> {
    const params = new URLSearchParams({ field })
    if (options?.search) params.set('search', options.search)
    if (options?.limit != null) params.set('limit', String(options.limit))
    return this.request<{ values: string[]; hasMore: boolean }>(
      `/admin/api/resources/${encodeURIComponent(resourceId)}/actions/values?${params.toString()}`,
    )
  }

  search(resourceId: string, query: string): Promise<ListResponse> {
    const qs = query ? `?q=${encodeURIComponent(query)}` : ''
    return this.request<ListResponse>(
      `/admin/api/resources/${encodeURIComponent(resourceId)}/actions/search${qs}`,
    )
  }

  /** Cross-resource search. Fans `query` out to every registered resource's
   *  `search` action; resources the principal cannot access are omitted.
   *
   *  Accepts an optional `AbortSignal` so the command-palette dialog can
   *  cancel an in-flight request when the user keeps typing — without this
   *  the server is hit once per keystroke and stale responses race with
   *  newer ones. */
  globalSearch(
    query: string,
    perResourceLimit?: number,
    options: { signal?: AbortSignal } = {},
  ): Promise<GlobalSearchResponse> {
    const params = new URLSearchParams({ q: query })
    if (perResourceLimit != null) params.set('perResourceLimit', String(perResourceLimit))
    return this.request<GlobalSearchResponse>(
      `/admin/api/global-search?${params.toString()}`,
      options.signal ? { signal: options.signal } : {},
    )
  }

  /**
   * Prime a custom record-scoped action (`method: 'get'` server-side).
   * Action components call this to fetch initial data before the operator
   * submits; handlers branch on `request.method !== 'post'` to skip their
   * mutating path.
   */
  fetchRecordAction(
    resourceId: string,
    recordId: string,
    actionName: string,
    query: Record<string, string> = {},
  ): Promise<CustomActionResponse> {
    const search = new URLSearchParams(query).toString()
    return this.request<CustomActionResponse>(
      `/admin/api/resources/${encodeURIComponent(resourceId)}/records/${encodeURIComponent(recordId)}/actions/${encodeURIComponent(actionName)}${search ? `?${search}` : ''}`,
    )
  }

  /** Prime a custom resource-scoped action (`method: 'get'` server-side). */
  fetchResourceAction(
    resourceId: string,
    actionName: string,
    query: Record<string, string> = {},
  ): Promise<CustomActionResponse> {
    const search = new URLSearchParams(query).toString()
    return this.request<CustomActionResponse>(
      `/admin/api/resources/${encodeURIComponent(resourceId)}/actions/${encodeURIComponent(actionName)}${search ? `?${search}` : ''}`,
    )
  }

  /** Invoke a custom record-scoped action (actionType: 'record'). */
  invokeRecordAction(
    resourceId: string,
    recordId: string,
    actionName: string,
    payload: Record<string, unknown> = {},
  ): Promise<CustomActionResponse> {
    return this.request<CustomActionResponse>(
      `/admin/api/resources/${encodeURIComponent(resourceId)}/records/${encodeURIComponent(recordId)}/actions/${encodeURIComponent(actionName)}`,
      { method: 'POST', body: JSON.stringify(payload) },
    )
  }

  /** Invoke a custom bulk-scoped action (actionType: 'bulk'). */
  invokeBulkAction(
    resourceId: string,
    actionName: string,
    recordIds: ReadonlyArray<string>,
    payload: Record<string, unknown> = {},
  ): Promise<CustomActionResponse> {
    // `recordIds` rides alongside the payload — the server lifts it back out
    // into `params.recordIds` and passes the rest through as the payload.
    return this.request<CustomActionResponse>(
      `/admin/api/resources/${encodeURIComponent(resourceId)}/actions/${encodeURIComponent(actionName)}`,
      { method: 'POST', body: JSON.stringify({ ...payload, recordIds: Array.from(recordIds) }) },
    )
  }

  /** Invoke a custom resource-scoped action (actionType: 'resource'). */
  invokeResourceAction(
    resourceId: string,
    actionName: string,
    payload: Record<string, unknown> = {},
  ): Promise<CustomActionResponse> {
    return this.request<CustomActionResponse>(
      `/admin/api/resources/${encodeURIComponent(resourceId)}/actions/${encodeURIComponent(actionName)}`,
      { method: 'POST', body: JSON.stringify(payload) },
    )
  }

  /**
   * Run a time-series aggregation. KPI mode = `step: 'all'`. Multi-series
   * via secondary `groupBy` (top-N truncation server-side).
   */
  timeseries(query: TimeSeriesQuery): Promise<TimeSeriesResponse> {
    const body: Record<string, unknown> = {
      resource: query.resource,
      dateField: query.dateField,
      step: query.step,
      metric: query.metric,
      from: toIsoDateTime(query.from, 'start'),
      to: toIsoDateTime(query.to, 'end'),
    }
    if (query.field) body.field = query.field
    if (query.groupBy) body.groupBy = query.groupBy
    if (query.topN != null) body.topN = query.topN
    if (query.filters && Object.keys(query.filters).length) {
      body.filters = query.filters
    }
    if (query.comparePrevious) body.comparePrevious = true
    if (query.groupByLabelResource) body.groupByLabelResource = query.groupByLabelResource
    return this.request<TimeSeriesResponse>('/admin/api/timeseries', {
      method: 'POST',
      body: JSON.stringify(body),
    })
  }

  listHistory(
    resourceId: string,
    recordId: string,
    query: { limit?: number; offset?: number } = {},
  ): Promise<HistoryListResponse> {
    const params = new URLSearchParams()
    if (query.limit != null) params.set('limit', String(query.limit))
    if (query.offset != null) params.set('offset', String(query.offset))
    const qs = params.toString() ? `?${params.toString()}` : ''
    return this.request<HistoryListResponse>(
      `/admin/api/resources/${encodeURIComponent(resourceId)}/records/${encodeURIComponent(recordId)}/history${qs}`,
    )
  }

  getHistoryRevision(
    resourceId: string,
    recordId: string,
    revisionId: string,
  ): Promise<HistoryRevisionResponse> {
    return this.request<HistoryRevisionResponse>(
      `/admin/api/resources/${encodeURIComponent(resourceId)}/records/${encodeURIComponent(recordId)}/history/${encodeURIComponent(revisionId)}`,
    )
  }

  revertHistoryRevision(
    resourceId: string,
    recordId: string,
    revisionId: string,
    body: { reason?: string } = {},
  ): Promise<RecordResponse> {
    return this.request<RecordResponse>(
      `/admin/api/resources/${encodeURIComponent(resourceId)}/records/${encodeURIComponent(recordId)}/history/${encodeURIComponent(revisionId)}/revert`,
      { method: 'POST', body: JSON.stringify(body) },
    )
  }

  listAuditLog(query: AuditLogQuery = {}): Promise<AuditLogResponse> {
    const params = new URLSearchParams()
    if (query.resourceId) params.set('resourceId', query.resourceId)
    if (query.recordId) params.set('recordId', query.recordId)
    if (query.userId) params.set('userId', query.userId)
    if (query.actions?.length) params.set('actions', query.actions.join(','))
    if (query.from) params.set('from', toIsoDateTime(query.from, 'start'))
    if (query.to) params.set('to', toIsoDateTime(query.to, 'end'))
    if (query.limit != null) params.set('limit', String(query.limit))
    if (query.offset != null) params.set('offset', String(query.offset))
    if (query.before != null) params.set('before', String(query.before))
    if (query.beforeId != null) params.set('beforeId', query.beforeId)
    const qs = params.toString() ? `?${params.toString()}` : ''
    return this.request<AuditLogResponse>(`/admin/api/audit-log${qs}`)
  }

  /**
   * Upload a single file for a `type: 'file'` property, reporting progress
   * via `options.onProgress`. Uses `XMLHttpRequest` because the fetch API
   * does not expose upload-side progress events.
   *
   * Returns the metadata record for the uploaded file. The server endpoint
   * (`POST /admin/api/resources/:id/actions/upload`) accepts batch uploads
   * and replies with an array; we send one file per request and unwrap the
   * single result so the caller gets per-file progress and per-file errors.
   */
  uploadFile(
    resourceId: string,
    field: string,
    file: File,
    options: UploadFileOptions = {},
  ): Promise<UploadedFileInfo> {
    const url = `${this.baseUrl}/admin/api/resources/${encodeURIComponent(resourceId)}/actions/upload?field=${encodeURIComponent(field)}`
    const form = new FormData()
    form.append('files', file)
    const fail = (status: number, code: UploadErrorCode): AdminApiError =>
      new AdminApiError(status, options.messages?.[code] ?? DEFAULT_UPLOAD_MESSAGES[code], code)
    return new Promise<UploadedFileInfo>((resolve, reject) => {
      const xhr = new XMLHttpRequest()
      xhr.open('POST', url, true)
      xhr.withCredentials = this.credentials !== 'omit'
      for (const [k, v] of Object.entries(this.scopedHeaders())) xhr.setRequestHeader(k, v)
      xhr.responseType = 'text'
      xhr.upload.onprogress = (ev): void => {
        if (!options.onProgress) return
        const total = ev.lengthComputable ? ev.total : file.size
        const loaded = ev.loaded
        options.onProgress({
          loaded,
          total,
          percent: total > 0 ? Math.min(100, Math.round((loaded / total) * 100)) : 0,
        })
      }
      xhr.onload = (): void => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            const arr = JSON.parse(xhr.responseText) as UploadedFileInfo[]
            const first = arr[0]
            if (!first) {
              reject(fail(500, 'emptyResponse'))
              return
            }
            // Emit a final 100% progress tick so UI can settle the bar.
            options.onProgress?.({ loaded: file.size, total: file.size, percent: 100 })
            resolve(first)
          } catch {
            // The parse error's own message names a byte offset in a body the
            // user never sees — useless to them, so use the translatable one.
            reject(fail(500, 'invalidResponse'))
          }
        } else {
          reject(new AdminApiError(xhr.status, xhr.responseText || xhr.statusText))
        }
      }
      xhr.onerror = (): void => reject(fail(0, 'network'))
      xhr.onabort = (): void => reject(fail(0, 'aborted'))
      if (options.signal) {
        if (options.signal.aborted) {
          xhr.abort()
          return
        }
        options.signal.addEventListener('abort', () => xhr.abort(), { once: true })
      }
      xhr.send(form)
    })
  }

  /**
   * Upload many files with bounded concurrency, reporting per-file progress
   * via `options.onItem*` callbacks. Each file is sent in its own request,
   * so partial failures do not affect already-completed uploads.
   *
   * Returns the array of successful results in the order files were passed.
   * Failed entries are omitted from the returned array; consumers wanting
   * to react to failures should observe `onItemError`.
   */
  async uploadFiles(
    resourceId: string,
    field: string,
    files: ReadonlyArray<File>,
    options: UploadFilesOptions = {},
  ): Promise<UploadedFileInfo[]> {
    if (files.length === 0) return []
    const concurrency = Math.max(1, options.concurrency ?? 3)
    const results: Array<UploadedFileInfo | null> = new Array(files.length).fill(null)
    let cursor = 0
    const runOne = async (): Promise<void> => {
      while (true) {
        const i = cursor++
        if (i >= files.length) return
        const file = files[i]!
        options.onItemStart?.(i, file)
        try {
          const info = await this.uploadFile(resourceId, field, file, {
            signal: options.signal,
            onProgress: (p) => options.onItemProgress?.(i, file, p),
            ...(options.messages ? { messages: options.messages } : {}),
          })
          results[i] = info
          options.onItemComplete?.(i, file, info)
        } catch (err) {
          const e = err instanceof Error ? err : new Error(String(err))
          options.onItemError?.(i, file, e)
        }
      }
    }
    const workers = Array.from({ length: Math.min(concurrency, files.length) }, () => runOne())
    await Promise.all(workers)
    return results.filter((r): r is UploadedFileInfo => r != null)
  }

  permissionMatrix(roleId?: string): Promise<PermissionMatrixResource[]> {
    const query = roleId ? `?${new URLSearchParams({ roleId })}` : ''
    return this.request(`/admin/api/permissions-matrix${query}`)
  }

  previewRolePermissions(input: RolePreviewInput): Promise<RolePreviewResult> {
    return this.request('/admin/api/permissions-matrix/preview', {
      method: 'POST',
      body: JSON.stringify(input),
    })
  }

  savedViews(resourceId: string): Promise<SavedViewsResponse> {
    return this.request(`/admin/api/saved-views/${encodeURIComponent(resourceId)}`)
  }

  createSavedView(
    resourceId: string,
    input: SavedViewInput & Pick<SavedView, 'visibility'>,
  ): Promise<SavedView> {
    return this.request(`/admin/api/saved-views/${encodeURIComponent(resourceId)}`, {
      method: 'POST',
      body: JSON.stringify(input),
    })
  }

  updateSavedView(resourceId: string, view: SavedView, input: SavedViewInput): Promise<SavedView> {
    return this.request(
      `/admin/api/saved-views/${encodeURIComponent(resourceId)}/${view.visibility}/${encodeURIComponent(view.id)}`,
      {
        method: 'PUT',
        body: JSON.stringify(input),
      },
    )
  }

  async deleteSavedView(resourceId: string, view: SavedView): Promise<void> {
    await this.request(
      `/admin/api/saved-views/${encodeURIComponent(resourceId)}/${view.visibility}/${encodeURIComponent(view.id)}`,
      {
        method: 'DELETE',
      },
    )
  }

  /** Load the current user's dashboard layout from the server config store. */
  loadDashboard(): Promise<{ dashboard: DashboardBlob; revision?: string | null }> {
    return this.request<{ dashboard: DashboardBlob; revision?: string | null }>(
      '/admin/api/dashboard',
    )
  }

  /** Persist the current user's dashboard layout to the server config store. */
  saveDashboard(
    dashboard: DashboardBlob,
    revision?: string,
  ): Promise<{ ok: boolean; revision?: string }> {
    return this.request<{ ok: boolean; revision?: string }>('/admin/api/dashboard', {
      ...(revision ? { headers: { 'If-Match': `"${revision}"` } } : {}),
      method: 'PUT',
      body: JSON.stringify(dashboard),
    })
  }

  cacheStats(): Promise<CacheStatsResponse> {
    return this.request<CacheStatsResponse>('/admin/api/cache/stats')
  }

  resetCacheStats(): Promise<CacheStatsResponse> {
    return this.request<CacheStatsResponse>('/admin/api/cache/stats/reset', { method: 'POST' })
  }

  invalidateResourceCache(resourceId: string): Promise<{ ok: true }> {
    return this.request<{ ok: true }>('/admin/api/cache/invalidate', {
      method: 'POST',
      body: JSON.stringify({ resourceId }),
    })
  }

  /** List API keys belonging to the current admin. */
  listApiKeys(): Promise<{ keys: ApiKeyRecord[] }> {
    return this.request<{ keys: ApiKeyRecord[] }>('/admin/api/api-keys')
  }

  /** Create a new API key. The plaintext secret is returned exactly once. */
  createApiKey(payload: {
    name: string
    permissions: Record<string, string[]>
    expiresInDays?: number | null
  }): Promise<{ key: string; record: ApiKeyRecord }> {
    return this.request<{ key: string; record: ApiKeyRecord }>('/admin/api/api-keys', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  }

  /** Patch a key — name/enabled/permissions/expiry. */
  updateApiKey(
    id: string,
    payload: {
      name?: string
      enabled?: boolean
      permissions?: Record<string, string[]>
      expiresInDays?: number | null
    },
  ): Promise<{ record: ApiKeyRecord }> {
    return this.request<{ record: ApiKeyRecord }>(`/admin/api/api-keys/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    })
  }

  /** Permanently revoke (delete) an API key. */
  deleteApiKey(id: string): Promise<{ success: true }> {
    return this.request<{ success: true }>(`/admin/api/api-keys/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    })
  }

  listWebhooks(): Promise<{ webhooks: WebhookRecord[] }> {
    return this.request<{ webhooks: WebhookRecord[] }>('/admin/api/webhooks')
  }

  createWebhook(payload: WebhookInput): Promise<{ webhook: WebhookRecord }> {
    return this.request<{ webhook: WebhookRecord }>('/admin/api/webhooks', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  }

  updateWebhook(id: string, payload: Partial<WebhookInput>): Promise<{ webhook: WebhookRecord }> {
    return this.request<{ webhook: WebhookRecord }>(
      `/admin/api/webhooks/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
    )
  }

  deleteWebhook(id: string): Promise<{ success: true }> {
    return this.request<{ success: true }>(`/admin/api/webhooks/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    })
  }

  listWebhookDeliveries(id: string, limit = 50): Promise<{ deliveries: WebhookDeliveryRecord[] }> {
    return this.request<{ deliveries: WebhookDeliveryRecord[] }>(
      `/admin/api/webhooks/${encodeURIComponent(id)}/deliveries?limit=${encodeURIComponent(String(limit))}`,
    )
  }

  testWebhook(id: string): Promise<{ success: true }> {
    return this.request<{ success: true }>(`/admin/api/webhooks/${encodeURIComponent(id)}/test`, {
      method: 'POST',
      body: '{}',
    })
  }

  /**
   * Cancel a still-pending upload — deletes the file from storage immediately.
   * Use when the user removes a freshly uploaded file *before* saving the
   * form. Files that have already been confirmed (record saved) cannot be
   * cancelled via this endpoint and the call will reject with 404.
   */
  async cancelUpload(resourceId: string, field: string, key: string): Promise<void> {
    const qs = `?field=${encodeURIComponent(field)}&key=${encodeURIComponent(key)}`
    const res = await this.fetchImpl(
      `${this.baseUrl}/admin/api/resources/${encodeURIComponent(resourceId)}/actions/upload${qs}`,
      { method: 'DELETE', credentials: this.credentials, headers: this.scopedHeaders() },
    )
    if (!res.ok && res.status !== 404) {
      const text = await res.text().catch(() => '')
      throw new AdminApiError(res.status, text || res.statusText)
    }
  }

  private mediaLibraryPath(target: MediaLibraryTarget, suffix = '', values = {}): string {
    const { resourceId, field, recordId } = target
    const query = new URLSearchParams({ field, ...(recordId ? { recordId } : {}), ...values })
    return `/admin/api/resources/${encodeURIComponent(resourceId)}/media-library${suffix}?${query}`
  }

  readonly mediaLibrary: MediaLibraryClient = {
    list: (target, search, before, signal) =>
      this.request(this.mediaLibraryPath(target, '', { search, ...(before ? { before } : {}) }), {
        signal,
      }),
    upload: (target, file) => {
      const body = new FormData()
      body.append('file', file)
      return this.request(this.mediaLibraryPath(target), { method: 'POST', body })
    },
    usage: (target, key, signal) =>
      this.request(this.mediaLibraryPath(target, '/usage', { key }), { signal }),
  }

  /**
   * Send a single image to the resource's `aiFill` action and receive a
   * `values` map the edit form can hydrate from. Uses multipart/form-data
   * because vision models expect raw bytes, not base64-stringified payloads.
   *
   * Supports an optional `signal` for cancellation and the demo-session 401
   * auto-restore logic (matching the behaviour of `request()`).
   */
  async aiFillFromImage(
    resourceId: string,
    file: File,
    options: { signal?: AbortSignal } = {},
  ): Promise<AiFillResponse> {
    const url = `${this.baseUrl}/admin/api/resources/${encodeURIComponent(resourceId)}/ai-fill`

    const doFetch = async (): Promise<AiFillResponse> => {
      const form = new FormData()
      form.append('image', file)
      const res = await this.fetchImpl(url, {
        method: 'POST',
        credentials: this.credentials,
        // Intentionally omit Content-Type — the browser sets it automatically
        // with the correct multipart/form-data boundary.
        headers: this.scopedHeaders(),
        body: form,
        signal: options.signal,
      })
      if (!res.ok) {
        const text = await res.text().catch(() => '')
        throw new AdminApiError(res.status, text || res.statusText)
      }
      return (await res.json()) as AiFillResponse
    }

    try {
      return await doFetch()
    } catch (err) {
      const canRestore =
        err instanceof AdminApiError && err.status === 401 && !options.signal?.aborted
      if (!canRestore) throw err
      const restored = await this.restoreDemoSession()
      if (!restored) throw err
      return doFetch()
    }
  }

  getAiAssistantSettings(): Promise<AiAssistantSettings> {
    return this.request<AiAssistantSettings>('/admin/api/ai-assistant/settings')
  }

  async updateAiAssistantSettings(payload: {
    enabled: boolean
    model: string
    apiKey?: string
    systemPrompt?: string
  }): Promise<AiAssistantSettings> {
    return this.request<AiAssistantSettings>('/admin/api/ai-assistant/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  }

  async sendAiAssistantChat(
    messages: AiAssistantChatMessage[],
    requestId?: string,
    locale?: string,
    conversationId?: string,
    clientContext?: AiClientContext,
    answer?: AssistantAnswer,
  ): Promise<AiAssistantChatEnqueueResponse> {
    return this.request<AiAssistantChatEnqueueResponse>('/admin/api/ai-assistant/chat', {
      method: 'POST',
      body: JSON.stringify({
        messages,
        ...(requestId ? { requestId } : {}),
        ...(locale ? { locale } : {}),
        ...(conversationId ? { conversationId } : {}),
        ...(clientContext ? { clientContext } : {}),
        ...(answer ? { answer } : {}),
      }),
    })
  }

  async listAiAssistantChats(): Promise<AiAssistantChatHistoryItem[]> {
    return this.request<AiAssistantChatHistoryItem[]>('/admin/api/ai-assistant/chats')
  }

  async getAiAssistantTask(taskId: string): Promise<AiAssistantTask> {
    return this.request<AiAssistantTask>(
      `/admin/api/ai-assistant/tasks/${encodeURIComponent(taskId)}`,
    )
  }

  reviewAssistantDashboard(
    taskId: string,
    action?: DashboardReviewAction,
  ): Promise<AiDashboardReview> {
    return this.request<AiDashboardReview>(
      `/admin/api/ai-assistant/tasks/${encodeURIComponent(taskId)}/dashboard`,
      action ? { method: 'POST', body: JSON.stringify({ action }) } : undefined,
    )
  }

  getMediaGenerationSettings(): Promise<MediaGenerationSettings> {
    return this.request<MediaGenerationSettings>('/admin/api/media-generation/settings')
  }

  updateMediaGenerationSettings(payload: {
    enabled: boolean
    apiKey?: string
  }): Promise<MediaGenerationSettings> {
    return this.request<MediaGenerationSettings>('/admin/api/media-generation/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  }

  getMediaGenerationCatalog(): Promise<MediaGenerationCatalogModel[]> {
    return this.request<MediaGenerationCatalogModel[]>('/admin/api/media-generation/catalog')
  }

  createMediaGenerationTask(payload: CreateMediaGenerationTaskInput): Promise<MediaGenerationTask> {
    return this.request<MediaGenerationTask>('/admin/api/media-generation/tasks', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  }

  getMediaGenerationTask(taskId: string): Promise<MediaGenerationTask> {
    return this.request<MediaGenerationTask>(
      `/admin/api/media-generation/tasks/${encodeURIComponent(taskId)}`,
    )
  }

  cancelMediaGenerationTask(taskId: string): Promise<MediaGenerationTask> {
    return this.request<MediaGenerationTask>(
      `/admin/api/media-generation/tasks/${encodeURIComponent(taskId)}/cancel`,
      { method: 'POST' },
    )
  }

  applyMediaGenerationTask(
    taskId: string,
    payload: { fileIndex: number; replaceExisting?: boolean },
  ): Promise<MediaGenerationTask> {
    return this.request<MediaGenerationTask>(
      `/admin/api/media-generation/tasks/${encodeURIComponent(taskId)}/apply`,
      { method: 'POST', body: JSON.stringify(payload) },
    )
  }
}

// ─── Time-series ──────────────────────────────────────────────────────────

const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/

const toIsoDateTime = (value: string, edge: 'start' | 'end'): string => {
  if (DATE_ONLY_RE.test(value)) {
    return `${value}T${edge === 'start' ? '00:00:00.000' : '23:59:59.999'}Z`
  }
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toISOString()
}

export type TimeSeriesMetric = AggregationOpName
export type TimeSeriesStep = AggregationStep

export interface TimeSeriesQuery {
  resource: string
  /** Property path of the date/datetime column used for X-axis bucketing. */
  dateField: string
  step: TimeSeriesStep
  metric: TimeSeriesMetric
  /** Required for non-count metrics. */
  field?: string
  /** Optional secondary breakdown — produces one series per distinct value. */
  groupBy?: string
  /** Maximum series count for grouped charts. Default 10. */
  topN?: number
  /**
   * When set, the server resolves each non-special series key (FK id) to a
   * human-readable title via `findMany` on this resource.
   */
  groupByLabelResource?: string
  /** ISO datetime, inclusive start. */
  from: string
  /** ISO datetime, inclusive end. */
  to: string
  /** List-page-style filters narrowing the dataset. */
  filters?: FilterMap
  /** When true, response includes the equal-length previous window (KPI delta). */
  comparePrevious?: boolean
}

export interface TimeSeriesPoint {
  /** UTC ISO instant for sub-day steps, otherwise YYYY-MM-DD. */
  date: string
  value: number
}

export interface TimeSeriesSeries {
  /** Series identifier. `'__total__'` when no `groupBy` is set, `'__other__'` for the topN remainder. */
  key: string
  points: TimeSeriesPoint[]
}

export interface TimeSeriesResponse {
  series: TimeSeriesSeries[]
  /** Populated when the request used `comparePrevious: true`. */
  previous?: TimeSeriesSeries[]
  /** Captured raw SQL — only present for callers whose role is allowed. */
  sql?: string
  /** `false` when the resource's adapter does not implement aggregateTimeSeries. */
  supported: boolean
  /** The normal list cannot reproduce this aggregation's row scope. */
  drilldownSupported?: false
  /** Populated when `groupByLabelResource` was set — maps series key → title. */
  resolvedLabels?: Record<string, string>
  /**
   * `true` when the adapter could not aggregate the full window and the
   * series reflect only a capped subset of rows — the chart is partial.
   */
  truncated?: boolean
  rollup?: { cached: number; computed: number; refreshedAt?: string }
}

export type HistoryOp = 'create' | 'update' | 'delete'

export interface HistoryDiffEntry {
  path: string
  before?: unknown
  after?: unknown
  kind: 'added' | 'changed' | 'removed'
}

export interface HistoryRevision {
  id: string
  resourceId: string
  recordId: string
  op: HistoryOp
  userId?: string
  snapshot: Record<string, unknown>
  snapshotBefore?: Record<string, unknown>
  createdAt: string
}

export interface HistoryListResponse {
  revisions: HistoryRevision[]
}

export interface HistoryRevisionResponse {
  revision: HistoryRevision
}

export interface AuditLogEntry {
  /** UUID v7 assigned by the writer; optional for legacy in-memory rows. */
  id?: string
  resourceId: string
  action: string
  recordId?: string
  recordIds?: string[]
  /** Human-readable title of the affected record, stored at write time. */
  recordTitle?: string
  userId?: string
  payload?: Record<string, unknown>
  result?: Record<string, unknown>
  at: number
}

export interface AuditLogQuery {
  resourceId?: string
  recordId?: string
  userId?: string
  actions?: string[]
  from?: string
  to?: string
  limit?: number
  offset?: number
  /** Unix-ms part of the audit-log cursor. */
  before?: number
  /** Id part of the audit-log cursor; prevents skipping equal timestamps. */
  beforeId?: string
}

export interface AuditLogResponse {
  events: AuditLogEntry[]
}

export interface CacheStatsEntry {
  namespace: string
  resourceId?: string
  hits: number
  misses: number
  bypasses: number
  sets: number
  skippedWrites: number
  computes: number
  computeMs: number
  coalesced: number
  readErrors: number
  writeErrors: number
  invalidations: number
  invalidationErrors: number
  lockWaits: number
}

export interface CacheStatsResponse {
  instanceId: string
  entries: CacheStatsEntry[]
  dirtyTags: string[]
  inFlight: number
}

/** Wire shape of an API key record exposed by `/admin/api/api-keys/*`. */
export interface ApiKeyRecord {
  id: string
  name: string | null
  start: string | null
  prefix: string | null
  enabled: boolean
  permissions: Record<string, string[]>
  expiresAt: string | null
  lastRequest: string | null
  createdAt: string
  updatedAt: string
}

export interface WebhookInput {
  name: string
  url: string
  events: string[]
  resourceId?: string | null
  enabled?: boolean
  secret?: string
  headers?: Record<string, string>
  filters?: Record<string, string>
  payloadFields?: string[]
}

export interface WebhookRecord extends Required<Omit<WebhookInput, 'secret'>> {
  id: string
  secret?: string
  createdAt: string
  updatedAt: string
}

export interface WebhookDeliveryRecord {
  id: string
  webhookId: string
  event: string
  payload: Record<string, unknown>
  status: 'pending' | 'success' | 'failed'
  responseStatus?: number
  responseBody?: string
  error?: string
  attempt: number
  createdAt: string
  deliveredAt?: string
}

export interface AiAssistantSettings {
  enabled: boolean
  configured: boolean
  provider: string
  providerName: string
  apiKeyUrl: string | null
  model: string
  maskedApiKey: string | null
  systemPrompt: string
  canManage: boolean
  canChat: boolean
  readOnly: boolean
}

export interface AiAssistantChatMessage {
  role: 'user' | 'assistant'
  content: string
}

/**
 * Snapshot of the admin frontend at the moment the user sent the message,
 * passed alongside the chat payload so the assistant can ground itself.
 */
export interface AiClientContext {
  /** Current window pathname, e.g. "/" or "/resources/posts/abc". */
  pathname?: string
}

/** Allowed navigation targets — mirrors the safe subset of `Route`. */
export type AiNavigateRoute =
  | { name: 'home' }
  | { name: 'audit-log' }
  | { name: 'list'; resourceId: string }
  | { name: 'show'; resourceId: string; recordId: string }
  | { name: 'settings'; section?: string }

/** Side-effect emitted by the assistant for the frontend to execute. */
export type AiUiAction =
  | { kind: 'navigate'; route: AiNavigateRoute }
  | { kind: 'refresh'; target: 'dashboard' }
  | { kind: 'open-media-generation'; prompt: string; mediaType?: 'image' | 'video' | 'music' }

export interface AiAssistantCitation {
  resourceId: string
  recordId?: string
  label: string
}

export interface AiAssistantChatResponse {
  message: { role: 'assistant'; content: string }
  citations: AiAssistantCitation[]
  toolCalls: Array<{ toolName: string; state: string }>
  taskId?: string
}

export interface AiAssistantChatEnqueueResponse {
  taskId: string
  status: 'pending' | 'running' | 'succeeded' | 'failed' | 'cancelled'
}

export interface AiAssistantChatHistoryItem {
  presentations?: { taskId: string; index: number }[]
  reviews?: { taskId: string; index: number }[]
  conversationId: string
  taskId: string
  title: string
  status: 'pending' | 'running' | 'succeeded' | 'failed' | 'cancelled'
  updatedAt: string
}

export type DashboardReviewAction = 'apply' | 'discard' | 'undo'
export interface AiDashboardReview {
  before: DashboardBlob
  after: DashboardBlob
  status: 'pending' | 'applied' | 'discarded' | 'undone' | 'stale'
  messages: import('@a2ui/web_core/v1_0').AgentToRendererMessage[]
}

export interface AiAssistantTask {
  id: string
  kind: string
  resourceId?: string
  recordId?: string
  userId?: string
  status: 'pending' | 'running' | 'succeeded' | 'failed' | 'cancelled'
  input: Record<string, unknown>
  output?: {
    text?: string
    citations?: AiAssistantCitation[]
    toolCalls?: Array<{ toolName: string }>
    uiActions?: AiUiAction[]
    dashboardReview?: boolean
    presentation?: AssistantPresentation
    [key: string]: unknown
  }
  error?: string
  progress: number | null
  createdAt: string
  updatedAt: string
  startedAt?: string
  finishedAt?: string
}

export interface MediaGenerationSettings {
  enabled: boolean
  configured: boolean
  provider: string
  providerName: string
  apiKeyUrl: string | null
  maskedApiKey: string | null
  canManage: boolean
  canGenerate: boolean
}

export interface CreateMediaGenerationTaskInput {
  requestId: string
  model: string
  input: Record<string, unknown>
  resourceId?: string
  recordId?: string
  actionName?: string
}

export interface MediaGenerationTask {
  id: string
  kind: string
  resourceId?: string
  recordId?: string
  userId?: string
  status: 'pending' | 'running' | 'succeeded' | 'failed' | 'cancelled'
  input: Record<string, unknown>
  output?: {
    providerTaskId?: string
    providerStatus?: string
    files?: Array<{ url: string; type: MediaGenerationFileType }>
    providerOutput?: Record<string, unknown>
    applied?: {
      fileIndex: number
      key: string
      url: string
      resourceId: string
      recordId: string
      property: string
      appliedAt: string
    }
    [key: string]: unknown
  }
  error?: string
  progress: number | null
  createdAt: string
  updatedAt: string
  startedAt?: string
  finishedAt?: string
}

export interface AiFillResponse {
  /** Map of property path → extracted value. Only fields the model could
   *  confidently extract are present; the form merges them into existing
   *  values without clobbering unrelated columns. */
  values: Record<string, unknown>
}

/** Metadata returned by `POST /upload` for one file. */
export interface UploadedFileInfo {
  key: string
  url: string
  name: string
  size: number
  mimeType: string
}

export interface MediaLibraryTarget {
  resourceId: string
  field: string
  recordId?: string
}

export interface MediaLibraryClient {
  list(
    target: MediaLibraryTarget,
    search: string,
    before?: string,
    signal?: AbortSignal,
  ): Promise<{ files: UploadedFileInfo[]; next?: string }>
  upload(target: MediaLibraryTarget, file: File): Promise<UploadedFileInfo>
  usage(target: MediaLibraryTarget, key: string, signal?: AbortSignal): Promise<{ count: number }>
}

/** Bytes-loaded snapshot emitted by `XMLHttpRequest.upload.onprogress`. */
export interface UploadProgress {
  loaded: number
  total: number
  /** 0–100, rounded. */
  percent: number
}

/**
 * Upload failures the client raises itself, rather than relaying a server
 * response. Surfaced as `AdminApiError.code` so UI can translate them.
 */
export type UploadErrorCode = 'emptyResponse' | 'invalidResponse' | 'network' | 'aborted'

/**
 * Translated replacements for the four client-side upload failures. This
 * module is deliberately i18n-unaware — the React layer passes strings in,
 * the same way `@modern-admin/ui` components take a `labels` prop.
 */
export type UploadErrorMessages = Partial<Record<UploadErrorCode, string>>

const DEFAULT_UPLOAD_MESSAGES: Record<UploadErrorCode, string> = {
  emptyResponse: 'Server returned no upload result',
  invalidResponse: 'Invalid upload response',
  network: 'Network error during upload',
  aborted: 'Upload aborted',
}

export interface UploadFileOptions {
  onProgress?: (p: UploadProgress) => void
  signal?: AbortSignal
  /** Translated messages for the client-side failures. */
  messages?: UploadErrorMessages
}

export interface UploadFilesOptions {
  /** Maximum concurrent in-flight requests. Default 3. */
  concurrency?: number
  signal?: AbortSignal
  onItemStart?: (index: number, file: File) => void
  onItemProgress?: (index: number, file: File, p: UploadProgress) => void
  onItemComplete?: (index: number, file: File, info: UploadedFileInfo) => void
  onItemError?: (index: number, file: File, error: Error) => void
  /** Translated messages for the client-side failures, per file. */
  messages?: UploadErrorMessages
}

export interface GlobalSearchHit {
  resourceId: string
  resourceName: string
  recordId: string
  title: string
  /** Property path whose value matched the query (omitted when matched on title or id). */
  matchedField?: string
  /** ~80-char excerpt with the matched substring near its center. */
  snippet?: string
  /** Relevance ranking — higher is better. Mirrors the server-side rubric. */
  score?: number
}

export interface GlobalSearchGroup {
  resourceId: string
  resourceName: string
  records: GlobalSearchHit[]
}

export interface GlobalSearchResponse {
  query: string
  groups: GlobalSearchGroup[]
  total: number
}

export class AdminApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    /**
     * Stable identifier for errors the client raises itself (as opposed to
     * relaying a server body). Lets callers translate the failure instead of
     * showing the English fallback in `message`.
     */
    public readonly code?: UploadErrorCode,
  ) {
    super(message)
    this.name = 'AdminApiError'
  }
}

export function isTransientAdminError(error: unknown): boolean {
  return (
    !(error instanceof AdminApiError) ||
    error.status === 408 ||
    error.status === 429 ||
    error.status >= 500
  )
}

/** Extract a human-readable message from any error thrown by AdminClient.
 *  The raw message is the HTTP response body text (often JSON). We try to
 *  parse the `.message` field from the JSON payload before falling back. */
export function parseApiError(err: unknown): { status?: number; message: string } {
  if (err instanceof AdminApiError) {
    try {
      const body = JSON.parse(err.message) as { message?: string }
      return { status: err.status, message: body.message ?? err.message }
    } catch {
      return { status: err.status, message: err.message }
    }
  }
  return { message: err instanceof Error ? err.message : String(err) }
}
