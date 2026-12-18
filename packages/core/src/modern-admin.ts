import { RecordConflictError } from './errors/record-conflict.js'
import { AnalyticsService } from './analytics/service.js'
import type { IAnalyticsRollupStore } from './analytics/rollup.js'
import { type BaseResource, type BaseRecord, type ParamsType, type RecordJSON } from './adapters'
import {
  BUILT_IN_ACTIONS,
  CacheRuntime,
  cacheKey,
  listTag,
  recordTag,
  recordsTag,
  rolePermissionsTag,
  stableCacheStringify,
  type Action,
  type ActionContext,
  type ActionRequest,
  type ActionResponse,
  type After,
  type Before,
  type CacheRuntimeOptions,
} from './actions'
import type { ResourceDecorator, ResourceJSON } from './decorators/resource-decorator.js'
import type { ActionDecorator } from './decorators/action-decorator.js'
import type { PropertyContextBase } from './decorators/property-options.js'
import {
  ResourcesFactory,
  type Adapter,
  type GlobalPlugin,
  type ResourceWithOptions,
} from './factories/resources-factory.js'
import {
  ResourceNotFoundError,
  RecordNotFoundError,
  ValidationError,
  ActionNotFoundError,
  ForbiddenError,
} from './errors'
import { TenantResolver, type TenantContext, type TenantOptions } from './tenancy.js'
import { flatten, unflatten } from './utils/flat.js'
import { uuidv7 } from './utils/uuid.js'
import type { ILogStore } from './system/ports.js'

export interface RegisterResourcesArgs {
  databases?: unknown[]
  resources?: Array<unknown | ResourceWithOptions>
  /** Defaults to adapters passed at construction time. */
  adapters?: Adapter[]
  /** Defaults to plugins passed at construction time. */
  plugins?: GlobalPlugin[]
}
import {
  AnonymousAuthProvider,
  ComponentLoader,
  ConsoleLogger,
  CrossInstanceCacheProvider,
  NoopCacheProvider,
  NoopRealtimeBus,
  withCrossInstanceInvalidation,
  type CurrentAdmin,
  type IAuthProvider,
  type ICacheProvider,
  type IComponentLoader,
  type ILogger,
  type IRealtimeBus,
  type RealtimeEvent,
} from './ports'
import { setActiveFeatureFlags } from './feature-flags.js'
import { Filter } from './filter/filter.js'
import { bindRelationFilterScope } from './filter/resolve-relations.js'

const sharedReadActions = new Set(['list', 'show', 'search', 'values'])

const actionTarget = (request: ActionRequest): string =>
  JSON.stringify([
    request.method,
    request.params.resourceId,
    request.params.action,
    request.params.recordId,
    request.params.recordIds,
  ])

export interface ModernAdminOptions {
  tenancy?: TenantOptions
  /** Optional audit sink for mutations in organization mode. */
  logStore?: ILogStore
  databases?: unknown[]
  resources?: Array<unknown | ResourceWithOptions>
  adapters?: Adapter[]
  rootPath?: string
  branding?: {
    /**
     * Product name. Surfaced through `/admin/api/config` and rendered in the
     * sidebar header, the loading splash, and the login screen — unless the
     * client overrides it via `AdminAppProps.brand.title`.
     */
    companyName?: string
  }
  auth?: IAuthProvider
  cache?: ICacheProvider
  analyticsRollupStore?: IAnalyticsRollupStore
  /** Tenant principals the background worker may precompute for scoped resources. */
  analyticsPrincipals?: (resource: string) => CurrentAdmin[] | Promise<CurrentAdmin[]>
  /** Trusted work list for tenant rollups. Each identity is re-authorized before use. */
  analyticsTenantPrincipals?: (
    resource: string,
  ) =>
    | Array<{ principal: CurrentAdmin; tenantId: string }>
    | Promise<Array<{ principal: CurrentAdmin; tenantId: string }>>
  /** Framework logger. Defaults to a console-backed implementation. */
  logger?: ILogger
  /** Failure-isolation, jitter, and retry tuning for the shared cache facade. */
  cacheRuntime?: Omit<CacheRuntimeOptions, 'logger'>
  /** Safety TTL for cached role permission matrices. Defaults to 5 minutes. */
  rolePermissionsCacheTtl?: number
  componentLoader?: IComponentLoader
  realtime?: IRealtimeBus
  /**
   * Cross-cutting plugins applied to **every** registered resource (subject
   * to each plugin's `include`/`exclude` filter). Use for audit logs,
   * logging, observability, etc. Per-resource plugins go in
   * `ResourceWithOptions.features`.
   */
  plugins?: GlobalPlugin[]
  /**
   * Resource id whose rows store admin role definitions. When set,
   * `invoke()` looks up the principal's `role` in that resource and
   * gates the requested action against the row's `permissions` field
   * (shape: `Record<resourceId, action[]>`, `'*'` is a wildcard).
   *
   * The resource is expected to expose at least an `id` property and a
   * `permissions` property (JSON). The reference apps in this repo wire
   * `'roles'` against `MaRole` (Prisma) or a standalone in-memory table.
   *
   * If unset, role-based gating is a no-op — the only access check is
   * the api-key gate (when the principal carries an `apiKey` claim) plus
   * any `isAccessible` overrides on individual actions.
   */
  rolesResourceId?: string
  /**
   * Capability flags surfaced to the SPA via `toJSON()`. Transports populate
   * this from the runtime configuration of optional subsystems (history
   * store, log store, webhook store, api-key service, AI assistant…). The
   * frontend uses the flags to hide navigation entries, settings sections,
   * and per-record controls for features that aren't wired up, so it never
   * issues requests that would 501/404 nor renders dead UI surfaces.
   *
   * When unset, every flag defaults to `false` — the SPA renders the bare
   * minimum (resources only) and skips every optional feature.
   */
  features?: Partial<AdminFeatures>
  /**
   * Explicit opt-in list of commercial feature flags to activate
   * (e.g. `['ai-fill', 'webhooks']`). Pro-tier packages
   * (`@modern-admin-pro/*`) only wire themselves up when their feature is
   * present here — independent of whether a valid license is detected.
   *
   * Activation is a two-layer check:
   *   1. the Pro package's own license-gate confirms a valid license that
   *      covers the feature (logs a warn + becomes a no-op otherwise);
   *   2. the orchestrator registers `featureFlags` here, and Pro plugins
   *      consult the global registry via `isFeatureActive(name)`.
   *
   * Listing a flag without a valid license still results in a no-op (the
   * license check inside the Pro package wins). Listing nothing keeps
   * every commercial plugin dormant even when its package is imported.
   */
  featureFlags?: string[]
}

/**
 * Per-role permission grant: keys are resource ids (or `'*'` to match
 * every resource), values are arrays of action names (or `['*']` to
 * match every action). Mirrors the api-key permission model exactly so
 * the same matrix UI/seed format works for both.
 */
export type RolePermissions = Record<string, string[]>

/**
 * Runtime capability flags advertised to the SPA. Each flag is `true` iff
 * the corresponding backend subsystem is wired and ready to serve
 * requests. The SPA reads these to gate optional UI surfaces.
 */
export interface AdminFeatures {
  /** Audit log page + sidebar entry. Backed by `logStore`. */
  auditLog: boolean
  /** Per-record revisions sheet. Backed by `historyStore`. */
  history: boolean
  /** Settings → Webhooks section. Backed by `webhookStore`. */
  webhooks: boolean
  /** Settings → API Keys section. Backed by `apiKeyService`. */
  apiKeys: boolean
  /** AI assistant floating widget + Settings section. Backed by `aiAssistant` options. */
  aiAssistant: boolean
  /** API-backed image/video generation, task preview and apply flows. */
  mediaGeneration: boolean
  /** Realtime WebSocket gateway (`@modern-admin/realtime`). When true the
   *  SPA connects to it and live-invalidates its query cache on mutation
   *  events from other sessions/instances. */
  realtime: boolean
  /** Cache diagnostics page + operator invalidation endpoint. */
  cache: boolean
  savedViews?: boolean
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
}

const resolveFeatures = (options?: Partial<AdminFeatures>): AdminFeatures => ({
  ...ALL_FEATURES_OFF,
  ...(options ?? {}),
})

export interface ModernAdminJSON {
  rootPath: string
  branding: ModernAdminOptions['branding']
  auth: Record<string, unknown>
  resources: ResourceJSON[]
  rolesResourceId?: string
  features: AdminFeatures
}

/**
 * Top-level orchestrator. Holds adapters, resources, decorators, and shared
 * services (auth/cache/components). Transports (NestJS, GraphQL, etc.) read
 * from this instance to dispatch requests.
 */
export class ModernAdmin {
  public readonly resources: BaseResource[]
  public readonly analytics: AnalyticsService
  public readonly auth: IAuthProvider
  /** Low-level provider escape hatch for adapter integrations. Framework and
   * application reads/invalidation should use `cacheRuntime` so fencing,
   * quarantine, metrics, and failure isolation remain active. */
  public readonly cache: ICacheProvider
  public readonly cacheRuntime: CacheRuntime
  public readonly logger: ILogger
  public readonly componentLoader: IComponentLoader
  public readonly realtime: IRealtimeBus
  public readonly rootPath: string

  /**
   * Reverse cache-dependency map: for resource B, the set of resources
   * whose cached responses embed B's data and therefore go stale when B
   * mutates. Sources:
   *
   *   * scalar reference properties — `list` batch-populates referenced
   *     records into the response (`populateReferences`),
   *   * m2m properties — read hooks hydrate reference + junction rows
   *     into both list and show responses (dependency on the reference
   *     resource comes from the property's `reference()`, on the junction
   *     from `custom().m2m.through`).
   *
   * Built lazily, reset when `registerResources` adds resources.
   */
  private cacheDependents: Map<string, { responses: Set<string>; rollups: Set<string> }> | null =
    null
  private readonly tenancy?: TenantResolver
  private readonly resourceValidators = new Set<(resources: readonly BaseResource[]) => void>()
  private readonly draftRolePermissions = new WeakMap<CurrentAdmin, RolePermissions>()
  private readonly loadedArchiveRecords = new WeakMap<ActionContext, BaseRecord>()
  private readonly archivePages = new WeakMap<ActionContext, Map<string, BaseRecord>>()

  constructor(public readonly options: ModernAdminOptions = {}) {
    // Publish the opted-in commercial feature flags into the process-global
    // registry before resources are built. Pro plugins read the registry
    // during their feature-factory / plugin-apply invocations triggered by
    // `ResourcesFactory.buildResources` below.
    setActiveFeatureFlags(options.featureFlags ?? [])
    this.rootPath = options.rootPath ?? '/admin'
    this.analytics = new AnalyticsService(this)
    this.auth = options.auth ?? new AnonymousAuthProvider()
    this.logger = options.logger ?? new ConsoleLogger()
    // Providers with pub/sub support (RedisCacheProvider with a subscriber
    // client) get wrapped so tag invalidations broadcast to sibling
    // instances; providers without it are used as-is.
    this.cache = withCrossInstanceInvalidation(
      options.cache ?? new NoopCacheProvider(),
      this.logger,
    )
    this.cacheRuntime = new CacheRuntime(this.cache, {
      ...options.cacheRuntime,
      logger: this.logger,
    })
    this.componentLoader = options.componentLoader ?? new ComponentLoader()
    this.realtime = options.realtime ?? new NoopRealtimeBus()
    this.resources = ResourcesFactory.buildResources({
      tenancyEnabled: Boolean(options.tenancy),
      databases: options.databases ?? [],
      resources: options.resources ?? [],
      adapters: options.adapters ?? [],
      plugins: options.plugins ?? [],
      logger: this.logger,
    })
    if (options.tenancy) {
      this.tenancy = new TenantResolver(options.tenancy)
      this.tenancy.configure(this.resources, options.rolesResourceId)
    }
    for (const resource of this.resources) {
      resource.decorate().resourceLookup = (id) => this.findResource(id)
    }
  }

  /**
   * Resolve the permission matrix for a role name from the configured
   * roles resource. Returns null if no `rolesResourceId` is set, the
   * resource is not registered, or the row is missing.
   *
   * Caches per-role through the shared provider, fenced and invalidated by
   * `role-perms` tags across replicas. Consumers should not mutate the result.
   */
  async getRolePermissions(roleName: string | undefined): Promise<RolePermissions | null> {
    if (!roleName) return null
    const resourceId = this.options.rolesResourceId
    if (!resourceId) return null
    const cached = await this.cacheRuntime.read<{ permissions: RolePermissions | null }>(
      cacheKey(
        'role-perms',
        stableCacheStringify([
          this.options.tenancy?.namespace ?? this.rootPath,
          resourceId,
          roleName,
        ]),
      ),
      {
        enabled: true,
        ttl: Math.max(1, this.options.rolePermissionsCacheTtl ?? 300),
        jitterRatio: 0,
        tags: [rolePermissionsTag(), rolePermissionsTag(roleName)],
      },
      async () => {
        // A missing roles resource is a static configuration condition. A DB
        // failure still propagates from `findOne`, preserving fail-closed auth.
        let resource: BaseResource
        try {
          resource = this.findResource(resourceId)
        } catch {
          return { permissions: null }
        }
        const record = await resource.findOne(roleName)
        const nested = record ? (unflatten(record.params) as Record<string, unknown>) : {}
        const raw = nested.permissions
        // BaseRecord flattening omits empty objects. On a role with a permissions
        // field, an omitted value represents an empty grant set.
        if (record && raw === undefined && resource.decorate().getPropertyByKey('permissions')) {
          return { permissions: {} }
        }
        const permissions =
          raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as RolePermissions) : null
        return { permissions }
      },
    )
    return cached.permissions
  }

  /** Security-sensitive operator hook. Raw-ORM/CLI role writers must call it. */
  async invalidateRolePermissionsCache(roleName?: string): Promise<void> {
    await this.cacheRuntime.invalidateTags(rolePermissionsTag(roleName))
  }

  private getCacheDependents() {
    if (!this.cacheDependents) {
      const map = new Map<string, { responses: Set<string>; rollups: Set<string> }>()
      const add = (dependency: string, dependent: string, storedReference = false): void => {
        if (dependency === dependent && !storedReference) return
        let bucket = map.get(dependency)
        if (!bucket) {
          bucket = { responses: new Set(), rollups: new Set() }
          map.set(dependency, bucket)
        }
        if (dependency !== dependent) bucket.responses.add(dependent)
        if (storedReference) bucket.rollups.add(dependent)
      }
      for (const resource of this.resources) {
        const decorator = resource.decorate()
        for (const property of decorator.properties) {
          const reference = property.reference()
          if (reference) add(reference, decorator.id, property.property.isStored())
          const m2m = property.custom().m2m as { through?: string } | undefined
          if (m2m?.through) add(m2m.through, decorator.id)
        }
      }
      this.cacheDependents = map
    }
    return this.cacheDependents
  }

  private async invalidateMutationRollups(resourceId: string, changed?: ParamsType[]) {
    const dependents = this.getCacheDependents()
    // Cascades can affect rows whose snapshots we do not have, including
    // more rows in the original resource when references form a cycle.
    const affected = new Set(dependents.get(resourceId)?.rollups)
    for (const id of affected) {
      for (const dependent of dependents.get(id)?.rollups ?? []) affected.add(dependent)
    }
    const cascadesToSource = affected.delete(resourceId)
    await Promise.all([
      this.analytics.mutation(resourceId, cascadesToSource ? undefined : changed),
      ...Array.from(affected, (id) => this.analytics.mutation(id)),
    ])
  }

  /**
   * Drop every cached response that can be stale after `resourceId`
   * mutated: its own list/search caches, its record caches (the given
   * `recordIds` when the affected rows are known — sibling records' show
   * caches survive — or all of them via the resource-wide `records:` tag
   * when they aren't), and the list/record caches of every resource whose
   * responses embed this resource's data (populated references, m2m
   * hydration).
   *
   * Built-in mutations call this automatically after their after-hooks;
   * custom action handlers and out-of-band writers (queues, scripts using
   * the ORM directly) can call it manually.
   */
  async invalidateResourceCaches(
    resourceId: string,
    recordIds: string[] = [],
    changed?: ParamsType[],
    tenant?: TenantContext,
  ): Promise<void> {
    await this.invalidateMutationRollups(resourceId, changed)
    const tags = new Set<string>([listTag(resourceId)])
    if (recordIds.length > 0) {
      for (const id of recordIds) tags.add(recordTag(resourceId, id))
    } else {
      tags.add(recordsTag(resourceId))
    }
    for (const dependent of this.getCacheDependents().get(resourceId)?.responses ?? []) {
      tags.add(listTag(dependent))
      tags.add(recordsTag(dependent))
    }
    await this.cacheRuntime.invalidateTags(
      Array.from(tags, (tag) => (tenant ? this.tenantCacheTag(tenant, tag) : tag)),
    )
  }

  actionCacheTags(context: ActionContext, tags: string[]): string[] {
    return this.tenantReadTags(tags, context.tenant)
  }

  tenantReadTags(tags: string[], tenant: TenantContext | undefined): string[] {
    if (!tenant) return tags
    return [
      ...tags,
      ...tags.map((tag) => this.tenantCacheTag(tenant, tag)),
      ...(this.options.rolesResourceId
        ? [rolePermissionsTag(), rolePermissionsTag(tenant.role)]
        : []),
    ]
  }

  tenantCacheKey(key: string, principal: CurrentAdmin | undefined, tenant: TenantContext): string {
    return cacheKey(
      'tenant-response',
      stableCacheStringify([
        this.options.tenancy?.namespace ?? this.rootPath,
        tenant,
        principal?.id,
        principal?.apiKey,
        key,
      ]),
    )
  }

  private tenantCacheTag(tenant: TenantContext, tag: string) {
    return `tenant:${JSON.stringify([this.options.tenancy?.namespace ?? this.rootPath, tenant.tenantId, tag])}`
  }

  /**
   * Release long-lived resources held by the orchestrator (currently the
   * cross-instance cache invalidation subscription). Transports call this
   * on graceful shutdown.
   */
  async dispose(): Promise<void> {
    await this.cacheRuntime.dispose()
    if (this.cache instanceof CrossInstanceCacheProvider) {
      await this.cache.dispose()
    }
  }

  findResource(id: string): BaseResource {
    const r = this.resources.find((res) => res.decorate().id === id)
    if (!r) throw new ResourceNotFoundError(id)
    return r
  }

  async resolveTenantPrincipal(
    identity: CurrentAdmin | undefined,
    requestedId?: string,
    recheck = false,
  ): Promise<CurrentAdmin | undefined> {
    return this.tenancy ? this.tenancy.resolve(identity, requestedId, recheck) : identity
  }

  tenantContext(principal: CurrentAdmin | undefined): TenantContext | undefined {
    return this.tenancy?.context(principal)
  }

  /** Resolve resources for an already authorized request, including related resources. */
  resourceForPrincipal(resourceId: string, principal?: CurrentAdmin): BaseResource {
    const resource = this.findResource(resourceId)
    if (!this.options.tenancy) return resource
    if (resource.decorate().options.tenancy?.mode === 'platform') {
      throw new ResourceNotFoundError(resourceId)
    }
    const tenant = this.tenantContext(principal)
    if (!tenant) throw new ForbiddenError()
    return resource.forTenant(tenant, async (params) => {
      for (const property of resource.decorate().properties) {
        const path = property.path()
        const value = params[path]
        const reference = property.reference()
        if (
          !reference ||
          !property.property.isStored() ||
          property.isArray() ||
          value == null ||
          value === ''
        )
          continue
        if (
          (typeof value === 'string' || typeof value === 'number') &&
          this.canExposeReference(resource, reference)
        ) {
          const field = this.referenceLookupField(resource, path, reference)
          if (
            field !== null &&
            (await this.loadReferences(reference, [String(value)], principal, field)).has(
              String(value),
            )
          )
            continue
        }
        throw new ValidationError({
          [path]: { type: 'foreignKey', message: 'Related record not found' },
        })
      }
    })
  }

  /**
   * @internal Resolve the lookup column for a scalar FK. Undefined denotes the
   * primary key and null denotes a tuple that cannot be resolved by a scalar.
   */
  referenceLookupField(
    resource: BaseResource,
    path: string,
    reference: string,
  ): string | undefined | null {
    const property = resource.property(path)
    const fields = property?.referenceFields()
    if (!fields) return undefined
    if (fields.length === 1) return fields[0]
    // Both sides are scoped to the same verified owner, so the owner
    // predicate supplies the other component of this foreign key.
    const source = resource.decorate().options.tenancy
    const sourceFields = property?.referenceSourceFields()
    if (
      fields.length !== 2 ||
      source?.mode !== 'tenant' ||
      sourceFields?.length !== 2 ||
      path === source.field
    )
      return null
    const ownerIndex = sourceFields.indexOf(source.field)
    const fieldIndex = sourceFields.indexOf(path)
    if (ownerIndex === -1 || fieldIndex === -1) return null
    const target = this.findResource(reference).decorate().options.tenancy
    return target?.mode === 'tenant' && fields[ownerIndex] === target.field
      ? fields[fieldIndex]!
      : null
  }

  /** Fetch once per relation. Only rows loaded here enter the per-record access check. */
  async loadReferences(
    id: string,
    ids: string[],
    principal?: CurrentAdmin,
    referenceField?: string,
  ): Promise<Map<string, BaseRecord>> {
    const resource = this.resourceForPrincipal(id, principal)
    const result = new Map<string, BaseRecord>()
    if (!ids.length) return result
    const tenant = this.tenantContext(principal)
    const show = tenant && resource.decorate().getAction('show')
    if (tenant && (!show || (await this.resolvePrincipalGate(principal))(id, 'show') !== null))
      return result
    const field = referenceField ? resource.property(referenceField) : undefined
    if (referenceField && (!field?.isStored() || field.isArray())) return result
    const allowed = show && (await this.accessiblePropertyPaths(resource, principal))
    if (allowed && field && !field.isId() && !allowed.has(field.path())) return result
    const records =
      field && !field.isId()
        ? await resource.find(
            new Filter({ [field.path()]: { operator: 'in', values: ids } }, resource),
            { limit: ids.length },
          )
        : await resource.findMany(ids)
    for (const record of records) {
      const key = field && !field.isId() ? record.get(field.path()) : record.id()
      if (key == null) continue
      if (show && allowed) {
        const accessible = await show.isAccessible({
          admin: this,
          resource,
          action: show.toDescriptor(),
          cache: this.cache,
          cacheRuntime: this.cacheRuntime,
          currentAdmin: principal,
          tenant,
          record,
        })
        if (!accessible) continue
        result.set(String(key), resource.build(filterParamsByPropertyPaths(record.params, allowed)))
      } else result.set(String(key), record)
    }
    return result
  }

  /**
   * Register additional resources after construction. Used by transports that
   * collect resources from feature modules (e.g. NestJS `forFeature`) and
   * need to attach them once all modules have initialised. Adapters default
   * to those passed at construction time.
   *
   * Resources whose decorated id already exists are silently skipped — this
   * lets the same registry drain run idempotently without throwing on a
   * second bootstrap (tests).
   */
  registerResources(args: RegisterResourcesArgs): BaseResource[] {
    const databases = args.databases ?? []
    const resources = args.resources ?? []
    const adapters = args.adapters ?? this.options.adapters ?? []
    const plugins = args.plugins ?? this.options.plugins ?? []
    if (databases.length === 0 && resources.length === 0) return []

    const built = ResourcesFactory.buildResources({
      tenancyEnabled: Boolean(this.options.tenancy),
      databases,
      resources,
      adapters,
      plugins,
      logger: this.logger,
    })
    const existing = new Set(this.resources.map((r) => r.decorate().id))
    const added = built.filter((r) => {
      const id = r.decorate().id
      if (existing.has(id)) return false
      existing.add(id)
      return true
    })
    if (added.length) {
      for (const validate of this.resourceValidators) validate([...this.resources, ...added])
    }
    this.tenancy?.configure(added, this.options.rolesResourceId)
    for (const r of added) {
      this.resources.push(r)
      r.decorate().resourceLookup = (id) => this.findResource(id)
    }
    if (added.length > 0) this.cacheDependents = null
    return added
  }

  /** Validate the current resource set and each subsequent registration before publishing it. */
  validateRegisteredResources(validate: (resources: readonly BaseResource[]) => void): void {
    validate(this.resources)
    this.resourceValidators.add(validate)
  }

  /**
   * Execute an action end-to-end: resolve the action, run access checks,
   * before-hooks, the handler, and after-hooks. Transports call this rather
   * than touching resources directly so they share the same hook semantics.
   */
  /**
   * The principal gates every `invoke()` runs before executing an action,
   * factored out so transports that fan data out *without* going through
   * `invoke()` — WebSocket subscriptions, realtime room joins — can enforce
   * the exact same authorization instead of re-implementing it. Throws
   * `ForbiddenError` on denial; returns normally when access is granted.
   *
   * Order matches `invoke()`:
   *   1. api-key allowlist (when the principal carries an `apiKey` claim),
   *   2. role matrix (when `rolesResourceId` is configured) with default-deny
   *      for anonymous principals,
   *   3. the action's own `isAccessible` hook.
   */
  private async assertActionAccess(
    decorator: ResourceDecorator,
    actionDecorator: ActionDecorator,
    context: ActionContext,
    draftPermissions?: RolePermissions,
  ): Promise<void> {
    const gate = await this.resolvePrincipalGate(context.currentAdmin, draftPermissions)
    const denial = gate(decorator.id, actionDecorator.name())
    if (denial) throw new ForbiddenError(denial)

    if (!(await actionDecorator.isAccessible(context))) {
      throw new ForbiddenError(`Action "${actionDecorator.name()}" is not accessible`)
    }
  }

  /**
   * Resolve the principal-level gates — api-key allowlist and role matrix —
   * into a synchronous predicate. Returns a denial reason for a rejected
   * resource×action pair, `null` when it passes.
   *
   * Async work (the role-permission lookup) happens once, here; the returned
   * predicate is pure, so callers that have to answer the question for *many*
   * pairs — the config snapshot, the per-record action annotation — pay for a
   * single lookup instead of one per action.
   *
   * These are exactly the gates `invoke()` applies before `isAccessible`,
   * which is the point: what the SPA renders is derived from the same verdict
   * that would run on click, so a button never offers an action that 403s.
   * Everything below is still enforced server-side — the UI filtering is a
   * consequence of the gate, never a replacement for it.
   */
  private async resolvePrincipalGate(
    currentAdmin: CurrentAdmin | undefined,
    draftPermissions?: RolePermissions,
  ): Promise<(resourceId: string, action: string) => string | null> {
    // Role-based principal gate. When `rolesResourceId` is configured the
    // principal's `role` is resolved against that resource's permission
    // matrix. Same matching shape as the api-key gate (`'*'` wildcards
    // for resource and action). Skipped entirely when no `rolesResourceId`
    // is configured (framework-wide opt-in).
    const rolesEnabled = Boolean(this.options.rolesResourceId)
    const role = currentAdmin?.role
    const perms = rolesEnabled ? (draftPermissions ?? (await this.getRolePermissions(role))) : null

    return (resourceId, action) => {
      if (this.tenancy) {
        const mode = this.tenancy.mode(resourceId)
        if (mode === 'platform' || (mode === 'sharedReadOnly' && !sharedReadActions.has(action))) {
          return 'Operation is unavailable for this organization'
        }
      }
      // API-key principal gate. If the principal carries an `apiKey` claim,
      // the requested resource×action must be in its allowlist. A wildcard
      // entry (`'*'` action or a `'*'` resource key) opens the gate. This
      // runs before `isAccessible` so resource-level guards can still further
      // restrict what an api-key holder can do.
      if (!apiKeyAllows(currentAdmin, resourceId, action)) {
        return `API key does not grant access to action "${action}" on "${resourceId}"`
      }

      if (!rolesEnabled) return null

      if (!role || !perms) {
        return 'No permission matrix is configured for the current role'
      }
      if (!permissionsAllow(perms, resourceId, action)) {
        return `Role "${role}" does not grant access to action "${action}" on "${resourceId}"`
      }
      return null
    }
  }

  /**
   * Non-throwing access check reusing the exact `invoke()` gates. Returns
   * `false` (rather than throwing) when the resource/action is unknown or the
   * principal is denied, so callers outside the action pipeline — notably the
   * realtime gateway gating room joins and GraphQL subscription setup — can
   * decide access without executing anything. Non-authorization errors
   * (e.g. a role lookup blowing up) propagate.
   * Set archived when checking another action's policy against a row in the recycle bin.
   */
  async canAccess(
    resourceId: string,
    action: string,
    currentAdmin?: CurrentAdmin,
    record?: BaseRecord,
    { archived = false }: { archived?: boolean } = {},
  ): Promise<boolean> {
    let resource: BaseResource
    try {
      if (this.tenancy && !this.tenantContext(currentAdmin))
        currentAdmin = await this.tenancy.resolve(currentAdmin)
      resource = this.resourceForPrincipal(resourceId, currentAdmin)
      const recycleBin = resource.decorate().options.recycleBin
      if (archived && !recycleBin) return false
      const useRecycleBin = useArchiveScope(resource, action, archived)
      if (useRecycleBin) resource = resource.forRecycleBin()
      if (record && (resource.tenantContext || useRecycleBin)) {
        const scoped = await resource.findOne(record.id())
        if (!scoped) return false
        record = scoped
      }
    } catch (error) {
      if (error instanceof ForbiddenError || error instanceof ResourceNotFoundError) return false
      throw error
    }
    const decorator = resource.decorate()
    const actionDecorator = decorator.getAction(action)
    if (!actionDecorator) return false
    const context: ActionContext = {
      admin: this,
      resource,
      action: actionDecorator.toDescriptor(),
      cache: this.cache,
      cacheRuntime: this.cacheRuntime,
      ...(this.tenancy ? { tenant: this.tenantContext(currentAdmin) } : {}),
      ...(record && actionDecorator.actionType() === 'record' ? { record } : {}),
      ...(currentAdmin !== undefined ? { currentAdmin } : {}),
    }
    if (record && useArchiveScope(resource, action, archived))
      this.loadedArchiveRecords.set(context, record)
    return this.canAccessWithContext(decorator, actionDecorator, context)
  }

  /** @internal Reuse an archived row loaded by the current action for its edit policy. */
  async canEditArchivedRecord(context: ActionContext): Promise<boolean> {
    const { record, resource, currentAdmin } = context
    if (!record) return false
    const decorator = resource.decorate()
    if (this.loadedArchiveRecords.get(context) !== record || record.resource !== resource)
      return this.canAccess(decorator.id, 'edit', currentAdmin, record, { archived: true })
    const edit = decorator.getAction('edit')
    return edit
      ? this.canAccessWithContext(decorator, edit, { ...context, action: edit.toDescriptor() })
      : false
  }

  /** @internal Retain adapter values for archive policies before serializing a page. */
  rememberArchivePage(context: ActionContext, records: BaseRecord[]): void {
    if (context.action.name === 'trash' && useArchiveScope(context.resource, context.action.name))
      this.archivePages.set(context, new Map(records.map((record) => [record.id(), record])))
  }

  private async canAccessWithContext(
    decorator: ResourceDecorator,
    actionDecorator: ActionDecorator,
    context: ActionContext,
  ): Promise<boolean> {
    try {
      const draft = context.currentAdmin && this.draftRolePermissions.get(context.currentAdmin)
      await this.assertActionAccess(decorator, actionDecorator, context, draft)
      return true
    } catch (err) {
      if (err instanceof ForbiddenError) return false
      throw err
    }
  }

  /** Evaluate an unsaved role against action access predicates without invoking actions. */
  async previewRolePermissions(
    resource: BaseResource,
    role: string,
    permissions: RolePermissions,
    currentAdmin: CurrentAdmin,
    record?: BaseRecord,
  ): Promise<Record<string, 'allowed' | 'denied' | 'needsRecord' | 'unavailable'>> {
    const principal = { ...currentAdmin, role }
    this.draftRolePermissions.set(principal, permissions)
    const gate = await this.resolvePrincipalGate(principal, permissions)
    const decorator = resource.decorate()
    const actions = decorator.toJSON().actions
    const entries = await Promise.all(
      actions.map(async (action) => {
        if (gate(decorator.id, action.name)) return [action.name, 'denied'] as const
        const candidate = decorator.getAction(action.name)!
        if (
          typeof candidate.merged.isAccessible === 'function' &&
          !record &&
          action.actionType !== 'resource'
        ) {
          return [action.name, 'needsRecord'] as const
        }
        try {
          const allowed = await candidate.isAccessible({
            admin: this,
            resource,
            action,
            currentAdmin: principal,
            cache: this.cache,
            cacheRuntime: this.cacheRuntime,
            ...(record && action.actionType === 'record' ? { record } : {}),
            ...(record && action.actionType === 'bulk' ? { records: [record] } : {}),
          })
          return [action.name, allowed ? 'allowed' : 'denied'] as const
        } catch {
          return [action.name, 'unavailable'] as const
        }
      }),
    ).finally(() => this.draftRolePermissions.delete(principal))
    return Object.fromEntries(entries)
  }

  private async prepareAction(request: ActionRequest, currentAdmin?: CurrentAdmin) {
    if (this.tenancy && !this.tenantContext(currentAdmin))
      currentAdmin = await this.tenancy.resolve(currentAdmin)
    const tenant = this.tenantContext(currentAdmin)
    const base = this.resourceForPrincipal(request.params.resourceId, currentAdmin)
    const resource =
      base.decorate().options.recycleBin && ['trash', 'restore'].includes(request.params.action)
        ? base.forRecycleBin()
        : base
    const decorator = resource.decorate()
    const actionDecorator = decorator.getAction(request.params.action)
    if (!actionDecorator) {
      throw new ActionNotFoundError(request.params.action, decorator.id)
    }
    if (
      decorator.options.recycleBin &&
      request.params.action === 'trash' &&
      request.method !== 'get'
    ) {
      throw new ActionNotFoundError(request.params.action, decorator.id)
    }
    if (
      tenant &&
      decorator.options.tenancy?.mode === 'sharedReadOnly' &&
      request.method !== 'get'
    ) {
      throw new ForbiddenError()
    }
    const context: ActionContext = {
      admin: this,
      resource,
      action: actionDecorator.toDescriptor(),
      cache: this.cache,
      cacheRuntime: this.cacheRuntime,
      ...(currentAdmin !== undefined ? { currentAdmin } : {}),
      ...(tenant ? { tenant } : {}),
    }

    bindRelationFilterScope(request, context)
    if (actionDecorator.actionType() === 'record') {
      const id = request.params.recordId
      if (id) {
        const record = await resource.findOne(id)
        if (record) context.record = record
        else if (tenant || (decorator.options.recycleBin && request.params.action === 'restore'))
          throw new RecordNotFoundError(id, decorator.id)
      }
    } else if (actionDecorator.actionType() === 'bulk') {
      const ids = (request.params.recordIds ?? '').split(',').filter(Boolean)
      if (ids.length > 0) {
        context.records = await resource.findMany(ids)
        if (tenant) {
          const found = new Set(context.records.map((record) => record.id()))
          const missing = ids.find((id) => !found.has(id))
          if (missing !== undefined) throw new RecordNotFoundError(missing, decorator.id)
        }
      }
    }

    if (context.record && useArchiveScope(resource, request.params.action))
      this.loadedArchiveRecords.set(context, context.record)
    await this.assertActionAccess(decorator, actionDecorator, context)

    return { decorator, actionDecorator, context }
  }

  /** Run authorization and the action's read-only validation callback. */
  async validateAction(request: ActionRequest, currentAdmin?: CurrentAdmin): Promise<void> {
    const { actionDecorator, context } = await this.prepareAction(request, currentAdmin)
    if (context.tenant) context.resource.rejectOwnerInput(request.payload ?? {})
    await actionDecorator.merged.validate?.(request, context)
  }

  async invoke<R extends ActionResponse = ActionResponse>(
    request: ActionRequest,
    currentAdmin?: CurrentAdmin,
  ): Promise<R> {
    const { decorator, actionDecorator, context } = await this.prepareAction(request, currentAdmin)
    let expectedValues = request.expectedValues && { ...request.expectedValues }
    const versionField = decorator.options.optimisticLock?.field
    if (versionField && actionDecorator.name() === 'edit' && request.method !== 'get') {
      if (!context.record)
        throw new RecordNotFoundError(request.params.recordId ?? '', decorator.id)
      const version = context.record.get(versionField) ?? null
      if (
        !request.useCurrentVersion &&
        !expectedValues &&
        request.expectedVersion !== String(version ?? 'unversioned')
      )
        throw new RecordConflictError()
      expectedValues = { ...expectedValues, [versionField]: version }
    }
    const target = context.tenant || expectedValues ? actionTarget(request) : undefined
    if (context.tenant) context.resource.rejectOwnerInput(request.payload ?? {})
    if (request.method !== 'get') await actionDecorator.merged.validate?.(request, context)

    const previous =
      decorator.options.analytics?.rollups && request.method !== 'get'
        ? (context.record ? [context.record] : (context.records ?? [])).map((record) => ({
            ...record.params,
          }))
        : undefined
    const action = actionDecorator.merged as unknown as Action<R>
    let req = request
    if (action.before) {
      const hooks = Array.isArray(action.before) ? action.before : [action.before]
      for (const fn of hooks as Before[]) {
        req = await fn(req, context)
      }
    }
    if (target !== undefined) {
      if (target !== actionTarget(req)) throw new ForbiddenError()
      context.resource.rejectOwnerInput(req.payload ?? {})
    }
    if (expectedValues) context.expectedValues = expectedValues
    if (request.method !== 'get') {
      for (const prepare of context.beforeHandler ?? []) await prepare(req)
    }
    const transactional = Boolean(context.tenant && request.method !== 'get')
    const afterCommit: Array<() => void | Promise<void>> | undefined = transactional
      ? []
      : undefined
    if (afterCommit) context.afterCommit = (callback) => afterCommit.push(callback)
    const execute = async (): Promise<R> => {
      let output = await action.handler(req, context)
      if (action.after) {
        const hooks = Array.isArray(action.after) ? action.after : [action.after]
        for (const fn of hooks as After<R>[]) {
          output = await fn(output, req, context)
        }
      }
      return output
    }
    let response: R
    try {
      response = transactional ? await context.resource.transaction(execute) : await execute()
    } catch (error) {
      // A hook can throw after the handler has committed.
      await this.invalidateMutationCaches(
        actionDecorator.name(),
        action.invalidates,
        {},
        request,
        context,
      )
      throw error
    }
    if (afterCommit) {
      for (const callback of afterCommit) {
        try {
          await callback()
        } catch (error) {
          this.logger.error('Post-commit action hook failed', { error })
        }
      }
    }
    await this.invalidateMutationCaches(
      actionDecorator.name(),
      action.invalidates,
      response,
      request,
      context,
      previous,
    )
    // Annotate before redacting: visibility predicates are the app's own
    // logic and routinely key on columns the viewer may not be allowed to
    // see (`isVisible: ctx => ctx.record?.params.internalState === 'x'`).
    // Running after the filter would feed them `undefined` and silently flip
    // their verdict per principal.
    response = await this.annotateRecordActions(response, context)
    response = await this.filterActionResponseProperties(response, context)
    if (context.tenant && request.method !== 'get' && this.options.logStore) {
      try {
        const { recordId, recordIds } = req.params
        await this.options.logStore.record({
          id: uuidv7(),
          tenantId: context.tenant.tenantId,
          resourceId: decorator.id,
          action: actionDecorator.name(),
          userId: context.currentAdmin!.id,
          at: Date.now(),
          ...(recordId ? { recordId } : {}),
          ...(recordIds ? { recordIds: recordIds.split(',').filter(Boolean) } : {}),
        })
      } catch (error) {
        this.logger.error('Tenant audit log write failed', { error })
      }
    }
    await this.emitMutationEvents(actionDecorator.name(), response, request, context)
    return response
  }

  /**
   * Central post-hook cache invalidation for mutations. The built-in
   * handlers already invalidate their own tags, but they run *before*
   * after-hooks — anything an after-hook writes (m2m junction diffs,
   * upload persistence) could otherwise be re-cached by a concurrent read
   * landing between the handler's invalidation and the hook. Running the
   * full invalidation again here — after every hook completed — closes
   * that window and additionally drops dependent resources' caches
   * (populated references, m2m hydration).
   *
   * Custom submissions invalidate their own resource by default.
   */
  private async invalidateMutationCaches(
    actionName: string,
    invalidates: Action['invalidates'],
    response: ActionResponse,
    request: ActionRequest,
    context: ActionContext,
    previous?: ParamsType[],
  ): Promise<void> {
    const decorator = context.resource.decorate()
    const resourceId = decorator.id
    const isRestore = actionName === 'restore' && Boolean(decorator.options.recycleBin)
    const isBuiltInMutation =
      actionName === 'new' ||
      actionName === 'edit' ||
      actionName === 'delete' ||
      actionName === 'bulkDelete' ||
      isRestore
    if (!isBuiltInMutation && invalidates === false) return

    // `new` GET renders the blank form; `edit` GET renders the current
    // values — neither mutates anything.
    if (request.method === 'get') return

    const recordResponse = response as { record?: { id?: string } }
    const recordIds = new Set<string>()
    if (request.params.recordId) recordIds.add(request.params.recordId)
    for (const id of (request.params.recordIds ?? '').split(',').filter(Boolean)) recordIds.add(id)
    if (recordResponse.record?.id) recordIds.add(String(recordResponse.record.id))

    const targets = new Set<string>()
    if (isBuiltInMutation || invalidates === true || invalidates === undefined)
      targets.add(resourceId)
    if (Array.isArray(invalidates)) for (const id of invalidates) targets.add(id)

    let changed: ParamsType[] | undefined
    if (previous && isBuiltInMutation) {
      const params = (response as { record?: RecordJSON }).record?.params
      if ((actionName === 'new' || isRestore) && params) changed = [params]
      if (actionName === 'edit' && params && previous.length) changed = [...previous, params]
      if (actionName === 'delete' && previous.length) changed = previous
      if (actionName === 'bulkDelete' && previous.length === recordIds.size) changed = previous
    }
    for (const target of targets) {
      await this.invalidateResourceCaches(
        target,
        (target === resourceId && isBuiltInMutation) ||
          (target === resourceId && invalidates === true)
          ? Array.from(recordIds)
          : [],
        target === resourceId ? changed : undefined,
        context.tenant,
      )
    }
    if (this.options.rolesResourceId && targets.has(this.options.rolesResourceId)) {
      await this.invalidateRolePermissionsCache()
    }
  }

  /**
   * Map mutation actions onto realtime bus events. Runs after-hooks have
   * already applied so the published record reflects the final state. Errors
   * from the bus are swallowed to keep the action result the source of truth.
   */
  private async emitMutationEvents(
    actionName: string,
    response: ActionResponse,
    request: ActionRequest,
    context: ActionContext,
  ): Promise<void> {
    if (request.method === 'get') return
    const decorator = context.resource.decorate()
    const resourceId = decorator.id
    const isRestore = actionName === 'restore' && Boolean(decorator.options.recycleBin)
    if (context.tenant) {
      // A bulk delete needs only one invalidation. Never publish record data.
      const kind =
        actionName === 'new' || isRestore
          ? 'created'
          : actionName === 'edit'
            ? 'updated'
            : actionName === 'delete' || actionName === 'bulkDelete'
              ? 'deleted'
              : undefined
      if (kind) {
        try {
          await this.realtime.publish({
            kind,
            resourceId,
            at: Date.now(),
            tenantId: context.tenant.tenantId,
            tenantNamespace: this.options.tenancy?.namespace ?? this.rootPath,
          })
        } catch {
          // A transport failure cannot undo the committed write.
        }
      }
      return
    }
    const events: RealtimeEvent[] = []
    const actorId = context.currentAdmin?.id ? String(context.currentAdmin.id) : undefined
    const at = Date.now()
    const recordResponse = response as {
      record?: { id?: string; params?: Record<string, unknown> }
    }
    const recordId = recordResponse.record?.id ?? request.params.recordId
    const params = recordResponse.record?.params

    if (actionName === 'new' || isRestore) {
      events.push({
        kind: 'created',
        resourceId,
        at,
        ...(recordId ? { recordId } : {}),
        ...(params ? { record: params } : {}),
        ...(actorId ? { actorId } : {}),
      })
    } else if (actionName === 'edit') {
      events.push({
        kind: 'updated',
        resourceId,
        at,
        ...(recordId ? { recordId } : {}),
        ...(params ? { record: params } : {}),
        ...(actorId ? { actorId } : {}),
      })
    } else if (actionName === 'delete' && recordId) {
      events.push({ kind: 'deleted', resourceId, recordId, at, ...(actorId ? { actorId } : {}) })
    } else if (actionName === 'bulkDelete') {
      const ids = (request.params.recordIds ?? '').split(',').filter(Boolean)
      for (const id of ids) {
        events.push({
          kind: 'deleted',
          resourceId,
          recordId: id,
          at,
          ...(actorId ? { actorId } : {}),
        })
      }
    }

    for (const event of events) {
      try {
        await this.realtime.publish(event)
      } catch {
        // bus failures must not break the action result.
      }
    }
  }

  /**
   * Public config snapshot — what UI/transports expose to the browser.
   *
   * Three call shapes, and the difference is a security boundary:
   *
   * - `toJSON()` — synchronous and **unfiltered**. Every property and every
   *   action descriptor, including ones declared `isVisible: false` or gated
   *   behind `isAccessible`. Only for trusted, server-side callers (tooling,
   *   introspection). Never serve this to an HTTP client.
   * - `toJSON(currentAdmin)` — filtered against that principal.
   * - `toJSON(null)` — filtered against *no* principal. This is what an
   *   anonymous HTTP request must get: `isAccessible` / `isVisible` run with
   *   `currentAdmin` absent, so a logged-out caller can never see more than
   *   a logged-in one.
   *
   * The filtered shapes prune action descriptors through the principal gates
   * and static access flags. Dynamic record predicates are deferred to
   * `RecordJSON.recordActions`, where the record is available.
   * Dropping an action here is a UI consequence, not the enforcement.
   */
  toJSON(): ModernAdminJSON
  toJSON(currentAdmin: CurrentAdmin | null): Promise<ModernAdminJSON>
  toJSON(currentAdmin?: CurrentAdmin | null): ModernAdminJSON | Promise<ModernAdminJSON> {
    if (currentAdmin !== undefined) {
      if (this.options.tenancy && !this.tenantContext(currentAdmin ?? undefined)) {
        return this.resolveTenantPrincipal(currentAdmin ?? undefined).then((principal) =>
          this.toJSON(principal ?? null),
        )
      }
      const principal = currentAdmin ?? undefined
      const tenant = this.tenantContext(principal)
      const available = this.options.tenancy
        ? this.resources.filter((r) => r.decorate().options.tenancy?.mode !== 'platform')
        : this.resources
      return Promise.all([
        this.resolvePrincipalGate(principal),
        Promise.all(
          available.map((r) => {
            const resource = tenant ? this.resourceForPrincipal(r.decorate().id, principal) : r
            return resource.decorate().toJSON({
              ...this.propertyAccessContext(resource, principal),
              cacheRuntime: this.cacheRuntime,
            })
          }),
        ),
      ]).then(([gate, resources]) => ({
        rootPath: this.rootPath,
        branding: this.options.branding,
        auth: this.auth.getUiProps(),
        resources: resources.map((resource) => ({
          ...resource,
          actions: resource.actions.filter((a) => gate(resource.id, a.name) === null),
        })),
        ...(this.options.rolesResourceId && !this.options.tenancy
          ? { rolesResourceId: this.options.rolesResourceId }
          : {}),
        features: resolveFeatures(
          this.options.tenancy
            ? {
                savedViews: this.options.features?.savedViews,
                csvImportResources: this.options.features?.csvImportResources,
                backgroundExport: this.options.features?.backgroundExport,
                activity: this.options.features?.activity,
                analyticsAlerts: this.options.features?.analyticsAlerts,
                realtime: this.options.features?.realtime,
                history: this.options.features?.history ?? false,
                auditLog: this.options.features?.auditLog ?? false,
                bulkEditResources: this.options.features?.bulkEditResources,
                aiAssistant: this.options.features?.aiAssistant,
                webhooks: this.options.features?.webhooks ?? false,
              }
            : this.options.features,
        ),
      }))
    }
    return {
      rootPath: this.rootPath,
      branding: this.options.branding,
      auth: this.auth.getUiProps(),
      resources: this.resources.map((r) => r.decorate().toJSON()),
      ...(this.options.rolesResourceId ? { rolesResourceId: this.options.rolesResourceId } : {}),
      features: resolveFeatures(this.options.features),
    }
  }

  propertyAccessContext(resource: BaseResource, currentAdmin?: CurrentAdmin): PropertyContextBase {
    const tenant = this.tenantContext(currentAdmin)
    if (this.tenancy && !tenant) throw new ForbiddenError()
    if (resource.tenantContext && resource.tenantContext.tenantId !== tenant?.tenantId)
      throw new ForbiddenError()
    if (tenant && !resource.tenantContext)
      resource = this.resourceForPrincipal(resource.decorate().id, currentAdmin)
    return {
      admin: this,
      resource,
      cache: this.cache,
      ...(currentAdmin !== undefined ? { currentAdmin } : {}),
      ...(tenant ? { tenant } : {}),
    }
  }

  async accessiblePropertyPaths(
    resource: BaseResource,
    currentAdmin?: CurrentAdmin,
  ): Promise<Set<string>> {
    const context = this.propertyAccessContext(resource, currentAdmin)
    const entries = await Promise.all(
      resource.decorate().properties.map(async (property) => ({
        path: property.path(),
        accessible:
          this.canExposeReference(resource, property.reference()) &&
          (await property.isAccessible(context)),
      })),
    )
    return new Set(entries.filter((entry) => entry.accessible).map((entry) => entry.path))
  }

  private canExposeReference(resource: BaseResource, reference: string | null): boolean {
    if (!this.options.tenancy || !reference) return true
    const mode = this.tenancy?.mode(reference)
    if (!mode || mode === 'platform') return false
    return (
      resource.decorate().options.tenancy?.mode !== 'sharedReadOnly' || mode === 'sharedReadOnly'
    )
  }

  async filterRecordJSON(
    record: RecordJSON,
    resource: BaseResource,
    currentAdmin?: CurrentAdmin,
  ): Promise<RecordJSON> {
    const allowed = await this.accessiblePropertyPaths(resource, currentAdmin)
    return filterRecordJSONByPropertyPaths(record, allowed, resource.titlePropertyPath())
  }

  /**
   * Stamp every returned record with the record-scoped actions it actually
   * offers: the principal gates (api-key allowlist, role matrix) narrow the
   * candidate set, then `isVisible` and `isAccessible` are resolved against
   * that record.
   *
   * This is where `isVisible` lives. It is a UI hint, not a security gate:
   * `invoke()` still authorizes through `isAccessible` alone, so hiding an
   * action never becomes the only thing standing between a principal and
   * the handler. What it buys is correct per-row menus — "Archive" on the
   * in-stock rows, "Restock" on the rest — which `ResourceJSON.actions`
   * cannot express because it is serialized without any record.
   *
   * Runs after the handler (so cached handler output stays un-annotated and
   * gets re-annotated per principal) and returns fresh objects rather than
   * mutating, for the same reason.
   */
  private async annotateRecordActions<R extends ActionResponse>(
    response: R,
    context: ActionContext,
  ): Promise<R> {
    const recordResponse = response as R & {
      record?: RecordJSON
      records?: RecordJSON[]
    }
    if (!recordResponse.record && !recordResponse.records) return response

    const resource = context.resource
    const decorator = resource.decorate()
    // Drop the actions the principal itself is barred from before asking the
    // per-record predicates: an api-key/role denial does not depend on the
    // row, and leaving those names in would advertise row menu entries that
    // `invoke()` rejects on click.
    const gate = await this.resolvePrincipalGate(context.currentAdmin)
    const candidates = decorator
      .recordActions()
      .filter((action) => gate(decorator.id, action.name()) === null)
    // No early return when `candidates` is empty: an absent `recordActions`
    // means "no opinion" to the client, which then fails open and offers the
    // whole menu. "The principal may run none of them" has to be said out
    // loud, as an empty array.

    // Predicates read `record.params.*`, so rebuild a BaseRecord from the
    // serialized params rather than threading the original instances through
    // the response shape (they're gone by now — the handler returned JSON).
    const archivePage = this.archivePages.get(context)
    const namesFor = async (json: RecordJSON): Promise<string[]> => {
      const record = resource.build(json.params)
      const archiveRecord = archivePage?.get(json.id)
      const checked = await Promise.all(
        candidates.map(async (action) => {
          const archivedRestore = action.name() === 'restore' && archiveRecord
          const actionContext: ActionContext = {
            ...context,
            record: archivedRestore || record,
            action: action.toDescriptor(),
          }
          if (archivedRestore) this.loadedArchiveRecords.set(actionContext, archivedRestore)
          const [visible, accessible] = await Promise.all([
            action.isVisible(actionContext),
            action.isAccessible(actionContext),
          ])
          return visible && accessible ? action.name() : null
        }),
      )
      return checked.filter((name): name is string => name !== null)
    }

    return {
      ...response,
      ...(recordResponse.record
        ? {
            record: {
              ...recordResponse.record,
              recordActions: await namesFor(recordResponse.record),
            },
          }
        : {}),
      ...(recordResponse.records
        ? {
            records: await Promise.all(
              recordResponse.records.map(async (record) => ({
                ...record,
                recordActions: await namesFor(record),
              })),
            ),
          }
        : {}),
    }
  }

  private async filterActionResponseProperties<R extends ActionResponse>(
    response: R,
    context: ActionContext,
  ): Promise<R> {
    const recordResponse = response as R & {
      record?: RecordJSON
      records?: RecordJSON[]
    }
    if (!recordResponse.record && !recordResponse.records) return response

    const allowed = await this.accessiblePropertyPaths(context.resource, context.currentAdmin)
    const titlePath = context.resource.titlePropertyPath()
    const project = (record: RecordJSON) =>
      filterRecordJSONByPropertyPaths(record, allowed, titlePath)
    return {
      ...response,
      ...(recordResponse.record ? { record: project(recordResponse.record) } : {}),
      ...(recordResponse.records ? { records: recordResponse.records.map(project) } : {}),
    }
  }
}

export const ACTIONS = BUILT_IN_ACTIONS

const useArchiveScope = (resource: BaseResource, action: string, archived = false): boolean =>
  Boolean(
    resource.decorate().options.recycleBin &&
    (archived || action === 'trash' || action === 'restore'),
  )

/**
 * Permissions claim attached by `BetterAuthProvider` (or any other auth
 * provider that supports API-key principals). When present, the principal
 * is restricted to the listed resource×action pairs. Without the claim, the
 * gate is a no-op (session-authenticated user retains existing semantics).
 *
 * Shape: `permissions[resourceId] = ['list', 'show', ...]`. The literal
 * string `'*'` is a wildcard — either as an action (all actions of that
 * resource) or as a resource key (every resource).
 */
interface ApiKeyClaim {
  id: string
  permissions: Record<string, string[]>
}

/**
 * Shared matcher for both the api-key gate and the role gate. Returns
 * true iff `perms` grants `action` on `resourceId`, treating `'*'` as a
 * wildcard for either dimension.
 *
 * Exported so callers outside the `invoke()` pipeline (e.g. the AI
 * assistant's `execute_sql` gate, future feature gates) can reuse the
 * exact same wildcard semantics without re-implementing them. The
 * `resourceId` is free-form: real resource ids gate `invoke()`,
 * synthetic ids like `'__sql__'` gate side-channel capabilities.
 */
export const permissionsAllow = (
  perms: Record<string, string[]>,
  resourceId: string,
  action: string,
): boolean => {
  const wildcardActions = perms['*']
  if (
    Array.isArray(wildcardActions) &&
    (wildcardActions.includes('*') || wildcardActions.includes(action))
  ) {
    return true
  }
  const allowed = perms[resourceId]
  if (!Array.isArray(allowed)) return false
  return allowed.includes('*') || allowed.includes(action)
}

const apiKeyAllows = (
  principal: CurrentAdmin | undefined,
  resourceId: string,
  action: string,
): boolean => {
  const claim = principal?.apiKey as ApiKeyClaim | undefined
  if (!claim) return true
  return permissionsAllow(claim.permissions ?? {}, resourceId, action)
}

const pathAllowed = (path: string, allowed: Set<string>): boolean =>
  allowed.has(path) || Array.from(allowed).some((prefix) => path.startsWith(`${prefix}.`))

const filterParamsByPropertyPaths = (params: ParamsType, allowed: Set<string>): ParamsType => {
  const flat = flatten(params)
  const result: ParamsType = {}
  for (const [key, value] of Object.entries(flat)) {
    if (pathAllowed(key, allowed)) result[key] = value
  }
  return unflatten(result) as ParamsType
}

const filterRecordJSONByPropertyPaths = (
  record: RecordJSON,
  allowed: Set<string>,
  titlePath: string | null,
): RecordJSON => ({
  ...record,
  ...(titlePath && !pathAllowed(titlePath, allowed) ? { title: record.id } : {}),
  params: filterParamsByPropertyPaths(record.params, allowed),
  populated: Object.fromEntries(
    Object.entries(record.populated).filter(([key]) => pathAllowed(key, allowed)),
  ),
  errors: Object.fromEntries(
    Object.entries(record.errors).filter(([key]) => pathAllowed(key, allowed)),
  ),
})
