import { type DynamicModule, Module, type Type, type Provider } from '@nestjs/common'
import { DiscoveryModule } from '@nestjs/core'
import { BullModule } from '@nestjs/bullmq'
import { transferDigest, transferNamespace, transferQueueOptions } from './transfer-access.js'
import {
  ModernAdmin,
  type CurrentAdmin,
  type IAiTaskStore,
  type IMediaGenerationProvider,
  type IConfigStore,
  type IHistoryStore,
  type IQueryableLogStore,
  type IWebhookStore,
  type ModernAdminOptions,
} from '@modern-admin/core'
import { MODERN_ADMIN, MODERN_ADMIN_API_KEY_SERVICE, MODERN_ADMIN_OPTIONS } from './tokens.js'
import type { IApiKeyService } from './api-keys.controller.js'
import { AiAssistantController } from './ai-assistant.controller.js'
import { AiAssistantService } from './ai-assistant.service.js'
import { AiAssistantProcessor } from './ai-assistant.processor.js'
import { AI_ASSISTANT_QUEUE } from './ai-assistant.constants.js'
import { ResourceController } from './resource.controller.js'
import { ConfigController } from './config.controller.js'
import { AuthController } from './auth.controller.js'
import { ApiKeysController } from './api-keys.controller.js'
import { ActivityController } from './activity.controller.js'
import { AnalyticsAlertsService, analyticsAlertsEnabled } from './analytics-alerts.service.js'
import { AnalyticsScheduler } from './analytics-scheduler.js'
import { AnalyticsController } from './analytics.controller.js'
import { HistoryController } from './history.controller.js'
import { AuditLogController } from './audit-log.controller.js'
import { GlobalSearchController } from './global-search.controller.js'
import { WebhooksController } from './webhooks.controller.js'
import { PermissionsMatrixController } from './permissions-matrix.controller.js'
import { SavedViewsController } from './saved-views.controller.js'
import { BulkEditController, BulkEditProcessor } from './bulk-edit.controller.js'
import { BULK_EDIT_QUEUE, BulkEditService } from './bulk-edit.service.js'
import { CsvImportController } from './csv-import.controller.js'
import { DataExportController, DataExportProcessor } from './data-export.controller.js'
import { DATA_EXPORT_QUEUE, DataExportService } from './data-export.service.js'
import type { DataTransferOptions } from './data-transfer.types.js'
import { DashboardController } from './dashboard.controller.js'
import { CacheController } from './cache.controller.js'
import { ModernAdminAuthGuard, ModernAdminConfigGuard } from './auth.guard.js'
import { ModernAdminCacheInterceptor } from './cache.interceptor.js'
import { AdminControllerScanner, ModernAdminBootstrapService } from './admin'
import type { AdminController } from './admin'
import type { ILlmProvider } from './llm-provider.js'
import type { IAiAssistantQueueDispatcher } from './ai-assistant.types.js'
import { translateServerMessage } from './server-i18n.js'
import type { LocaleBundle } from '@modern-admin/i18n'
import {
  MediaGenerationController,
  MediaGenerationWebhookController,
} from './media-generation.controller.js'
import { MediaGenerationService } from './media-generation.service.js'
import type { MediaGenerationOptions } from './media-generation.types.js'

export interface ModernAdminModuleOptions extends ModernAdminOptions {
  /**
   * Marks the dynamic module as a NestJS **global module** (`DynamicModule.global`),
   * so `MODERN_ADMIN`, `MODERN_ADMIN_OPTIONS`, and the guard/interceptor can be
   * resolved from feature modules without importing `ModernAdminModule` there.
   *
   * This is DI scope only. It registers **no** guard: every admin controller
   * already carries a class-level `@UseGuards(ModernAdminAuthGuard)`, and
   * `APP_GUARD` is never used by this package. (Earlier versions of this JSDoc
   * claimed it "registers the auth guard globally for the admin routes" — it
   * never did.)
   */
  global?: boolean
  /**
   * Optional telemetry adapter invoked after bootstrap. The Nest transport
   * owns the hook but does not depend on a concrete collector or network
   * client; `@modern-admin/telemetry` exports `reportModernAdminTelemetry`
   * for hosts that want the built-in opt-in reporter.
   */
  telemetry?: (admin: ModernAdmin) => void | Promise<void>
  /** Host-defined locale bundles used by server-side errors. */
  serverLocales?: ReadonlyArray<LocaleBundle>
  /**
   * Allow `GET /admin/api/config` to answer requests without a session.
   * Defaults to `false`.
   *
   * The payload is filtered either way — an anonymous request is built with a
   * `null` principal, so `isAccessible` / `isVisible` still run — but it does
   * disclose your resource ids, property paths, and enum values to anyone who
   * can reach the panel. Turn it on only when the SPA must render something
   * before login.
   */
  publicConfig?: boolean
  /** Store backing global/user/resource settings. Required for AI assistant settings persistence. */
  configStore?: IConfigStore
  /** Roles allowed to publish and update shared list views. Defaults to admin. */
  savedViewShareRoles?: string[]
  /** CSV import and Redis-backed background exports. */
  dataTransfer?: DataTransferOptions
  /** CronModule schedule. Without a queue, workers refresh hourly. */
  analyticsCron?: string | false
  /** Optional identity resolver for scheduled alerts. Defaults to the background export resolver. */
  analyticsAlerts?: { resolveCurrentAdmin: (userId: string) => Promise<CurrentAdmin | null> }
  /** Store backing long-running AI task metadata and event streaming. */
  aiTaskStore?: IAiTaskStore
  /** AI assistant configuration for the built-in chat widget + endpoints. */
  aiAssistant?: {
    /** Model backend. Defaults to the optional API Stock adapter. */
    provider?: ILlmProvider
    enabled?: boolean
    defaultModel?: string
    /** Seed API key from environment. Stored value from configStore takes precedence once set via UI. */
    apiKey?: string
    systemPrompt?: string
    includeResourceIds?: string[]
    excludeResourceIds?: string[]
    /** Enable verbose server-side logs for AI assistant jobs/tools. */
    debug?: boolean
    maxRecordsPerTool?: number
    maxSteps?: number
    chatRoles?: string[]
    /**
     * Rehydrate the current principal when a worker starts a chat turn. Return
     * null to deny access (e.g. a deactivated account). Use this for dynamic
     * membership or tenant claims. Without it, jobs use the id, role and email
     * captured on submission. Extra claims are never persisted by the worker.
     */
    resolveCurrentAdmin?: (userId: string) => Promise<CurrentAdmin | null>
    manageRoles?: string[]
    appName?: string
    appUrl?: string
    /**
     * Optional raw SQL query executor. When provided, the AI assistant gains
     * an `execute_sql` tool that runs read-only SELECT queries against the
     * host database, enabling aggregation, grouping, and JOIN operations that
     * the per-resource list/show/search tools cannot express.
     * This is a separate permission. Resource allowlists, property visibility,
     * and action hooks only shape schema hints and cannot constrain raw SQL.
     * Restrict readable tables, columns and rows in the database itself.
     *
     * SECURITY REQUIREMENT: the implementation MUST enforce read-only access
     * at the database level — not just in application code. Acceptable options:
     *
     *   1. PostgreSQL — wrap in a READ ONLY transaction (recommended):
     *        rawQuery: (sql) => prisma.$transaction(async (tx) => {
     *          await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY')
     *          return tx.$queryRawUnsafe(sql)
     *        })
     *
     *   2. Dedicated read-only DB user with GRANT SELECT only:
     *        rawQuery: (sql) => readOnlyPrisma.$queryRawUnsafe(sql)
     *      where `readOnlyPrisma` connects as a Postgres role without write
     *      privileges.
     *
     *   3. MySQL — read-only transaction:
     *        rawQuery: (sql) => pool.execute('START TRANSACTION READ ONLY')
     *          .then(() => pool.execute(sql).then(([rows]) => rows))
     *          .finally(() => pool.execute('ROLLBACK'))
     *
     * The tool also rejects any query not starting with SELECT before calling
     * this function, but that check is advisory — database-level enforcement
     * is mandatory and must be provided by the caller.
     */
    rawQuery?: (sql: string) => Promise<unknown[]>
    queue?: {
      /**
       * Alternative broker dispatcher. When present, the module does not
       * register its BullMQ queue/worker; the adapter must eventually invoke
       * `AiAssistantService.runChatJob(data, willRetry)` in its worker process.
       * Pass true when another attempt is scheduled on failure. The default is false.
       */
      dispatcher?: IAiAssistantQueueDispatcher
      attempts?: number
      backoffMs?: number
      removeOnComplete?: boolean | number
      removeOnFail?: boolean | number
    }
  }
  /** Webhook-driven image/video generation. The server never polls the provider. */
  mediaGeneration?: MediaGenerationOptions & { provider: IMediaGenerationProvider }
  /**
   * Implementation that powers `/admin/api/api-keys/*` (Settings → API
   * Keys). When omitted, the endpoints respond with 501. Hosts using
   * `BetterAuthProvider` can adapt `provider.getApiKeyAdmin()` into this
   * shape.
   */
  apiKeyService?: IApiKeyService
  /**
   * Roles allowed to see the raw SQL string captured by adapters in the
   * `/timeseries` response. Defaults to `['admin']`. Other roles get the
   * series only. Set to `[]` to disable SQL exposure entirely.
   */
  timeseriesSqlRoles?: string[]
  /** Store powering record revision history endpoints. */
  historyStore?: IHistoryStore
  /** Queryable store powering the audit-log endpoint. */
  logStore?: IQueryableLogStore
  /** Store powering Settings → Webhooks and webhook delivery metadata. */
  webhookStore?: IWebhookStore
  /** Optional queue dispatcher used by the Webhooks test endpoint. */
  webhookDispatcher?: {
    enqueue(job: { webhookId: string; event: string; payload: unknown }): void | Promise<void>
  }
  /** Dispatcher that resolves the webhook from a store bound to the supplied organization. */
  tenantWebhookDispatcher?: {
    enqueue(job: {
      tenantId: string
      webhookId: string
      event: string
      payload: unknown
    }): void | Promise<void>
  }
  /** Roles allowed to inspect and revert record history. Defaults to `['admin']`. */
  historyRoles?: string[]
  /** Roles allowed to inspect the audit log. Defaults to `['admin']`. */
  auditLogRoles?: string[]
  /** Roles allowed to manage outgoing webhooks. Defaults to `['admin']`. */
  webhookRoles?: string[]
  /** Roles allowed to edit the shared global dashboard layout. Defaults to `['admin']`. */
  dashboardRoles?: string[]
  /** Roles allowed to inspect cache metrics and invalidate resource caches. Defaults to `['admin']`. */
  cacheRoles?: string[]
  /**
   * When set, the bootstrap service calls `auth.seedAdmin(rootAdmin)` on every
   * app start. The implementation must be idempotent — it skips creation when
   * the user already exists. Requires `BetterAuthProvider` (or any `IAuthProvider`
   * that implements the optional `seedAdmin` method).
   */
  rootAdmin?: { email: string; password: string; name?: string; role?: string }
}

@Module({})
export class ModernAdminFeatureModule {}

@Module({})
class ModernAdminOptionsModule {}

/**
 * Derive the SPA capability flags from the optional subsystems the host
 * has wired into `ModernAdminModuleOptions`. The frontend reads these via
 * `/admin/api/config` and uses them to hide UI surfaces (audit-log link,
 * settings sections, per-record revisions button, AI assistant widget)
 * that would otherwise trigger 501/403 requests.
 *
 * Any explicit `features` entry on `options` overrides the derived value,
 * so deployments can hide a section that is technically configured.
 */
const deriveFeatures = (
  options: ModernAdminModuleOptions,
): ModernAdminModuleOptions['features'] => ({
  auditLog: typeof options.logStore?.list === 'function',
  history: options.historyStore !== undefined,
  webhooks: options.webhookStore !== undefined,
  apiKeys: options.apiKeyService !== undefined,
  aiAssistant: options.aiAssistant !== undefined,
  mediaGeneration: options.mediaGeneration !== undefined,
  // A wired realtime bus implies the host also mounts the WS gateway
  // (`ModernAdminRealtimeModule`); hosts that only publish server-side
  // can override with `features: { realtime: false }`.
  realtime: options.realtime !== undefined,
  cache: options.cache !== undefined,
  savedViews: options.configStore !== undefined,
  activity: Boolean(
    options.dataTransfer?.export ||
    options.dataTransfer?.bulkEdit ||
    (!options.tenancy && options.aiTaskStore && (options.aiAssistant || options.mediaGeneration)) ||
    analyticsAlertsEnabled(options),
  ),
  analyticsAlerts: analyticsAlertsEnabled(options),
  csvImportResources: Object.keys(options.dataTransfer?.imports ?? {}),
  backgroundExport: options.dataTransfer?.export !== undefined,
  bulkEditResources: Object.keys(options.dataTransfer?.bulkEdit?.resources ?? {}),
  ...(options.features ?? {}),
})

/**
 * NestJS dynamic module wrapping a single ModernAdmin instance.
 *
 * Resources are declared as classes that extend `AdminController` and are
 * decorated with `@AdminResource`. The bootstrap step
 * (`AdminControllerScanner` + `ModernAdminBootstrapService`) walks the
 * Nest DI container, picks up every class tagged with `@AdminResource`,
 * synthesises `ResourceWithOptions` from the metadata, and registers it
 * on the ModernAdmin instance.
 *
 * Two equivalent registration styles are supported:
 *
 * 1. **Natural Nest shape (recommended).** Call `forRoot({ global: true })`
 *    once, then declare each resource in a regular feature module via
 *    standard `controllers` / `providers` arrays:
 *
 *    ```ts
 *    @Module({
 *      controllers: [CommentsAdminController],
 *      providers: [AuditLogService],
 *    })
 *    export class CommentsAdminModule {}
 *    ```
 *
 *    Supporting services live in the same module as the controller, so
 *    DI resolves them naturally without further plumbing.
 *
 * 2. **Explicit `forFeature(...)`.** A thin helper that wraps the above
 *    in a synthetic feature module. Use it when you prefer to keep the
 *    registration colocated with the import.
 */
const buildControllers = (
  aiEnabled: boolean,
  exportEnabled: boolean,
  bulkEditEnabled: boolean,
): NonNullable<DynamicModule['controllers']> => [
  ResourceController,
  ConfigController,
  AuthController,
  ApiKeysController,
  ...(aiEnabled ? [AiAssistantController] : []),
  AnalyticsController,
  ActivityController,
  HistoryController,
  AuditLogController,
  GlobalSearchController,
  WebhooksController,
  DashboardController,
  PermissionsMatrixController,
  SavedViewsController,
  CsvImportController,
  ...(bulkEditEnabled ? [BulkEditController] : []),
  ...(exportEnabled ? [DataExportController] : []),
  CacheController,
  MediaGenerationController,
  MediaGenerationWebhookController,
]

const adminQueueNames = (
  assistantEnabled: boolean,
  exportEnabled: boolean,
  bulkEditEnabled: boolean,
) => [
  ...(assistantEnabled ? [AI_ASSISTANT_QUEUE] : []),
  ...(exportEnabled ? [DATA_EXPORT_QUEUE] : []),
  ...(bulkEditEnabled ? [BULK_EDIT_QUEUE] : []),
]

function adminQueueOptions(name: string, options: ModernAdminModuleOptions): { prefix?: string } {
  if (name !== AI_ASSISTANT_QUEUE) return transferQueueOptions(options)
  const namespace = transferNamespace(options)
  return namespace === undefined ? {} : { prefix: `modern-admin-ai-${transferDigest(namespace)}` }
}

/**
 * Providers shared by both entry points. `optionsProviders` differs (a value
 * vs. a factory); everything downstream of the resolved options is identical,
 * which is what keeps `forRootAsync` feature-equivalent to `forRoot`.
 */
const buildProviders = (
  aiEnabled: boolean,
  bullQueueEnabled: boolean,
  exportEnabled: boolean,
  bulkEditEnabled: boolean,
  optionsProviders: Provider[],
): Provider[] => [
  ...optionsProviders,
  // Resolved from the options rather than registered conditionally: the
  // service may only be known after an async factory runs, and a missing
  // provider would make `ApiKeysController` 501 while `deriveFeatures`
  // still advertised `apiKeys: true` to the SPA.
  {
    provide: MODERN_ADMIN_API_KEY_SERVICE,
    useFactory: (resolved: ModernAdminModuleOptions) => resolved.apiKeyService ?? null,
    inject: [MODERN_ADMIN_OPTIONS],
  },
  ...(aiEnabled ? [AiAssistantService, ...(bullQueueEnabled ? [AiAssistantProcessor] : [])] : []),
  ...(exportEnabled ? [DataExportService, DataExportProcessor] : []),
  ...(bulkEditEnabled ? [BulkEditService, BulkEditProcessor] : []),
  MediaGenerationService,
  AdminControllerScanner,
  ModernAdminBootstrapService,
  AnalyticsScheduler,
  AnalyticsAlertsService,
  ModernAdminAuthGuard,
  ModernAdminConfigGuard,
  // Bound per-controller via `@UseInterceptors` on the two controllers with
  // a `:resourceId` route param, not as an APP_INTERCEPTOR: a global binding
  // stamped `x-cache: BYPASS` on every response in the host app and pulled
  // any unrelated host route with a `:resourceId` param into admin caching.
  ModernAdminCacheInterceptor,
]

const MODULE_EXPORTS = [
  AnalyticsAlertsService,
  MODERN_ADMIN,
  MODERN_ADMIN_OPTIONS,
  MODERN_ADMIN_API_KEY_SERVICE,
  AdminControllerScanner,
  ModernAdminAuthGuard,
  ModernAdminConfigGuard,
  ModernAdminCacheInterceptor,
]

@Module({})
export class ModernAdminModule {
  static forRoot(options: ModernAdminModuleOptions): DynamicModule {
    const aiEnabled = options.aiAssistant !== undefined
    const bullQueueEnabled = !options.aiAssistant?.queue?.dispatcher
    const exportEnabled = options.dataTransfer?.export !== undefined
    const bulkEditEnabled = options.dataTransfer?.bulkEdit !== undefined
    assertBulkEditOptions(options)
    const admin = new ModernAdmin({
      ...options,
      features: deriveFeatures(options),
    })
    const queues = adminQueueNames(aiEnabled && bullQueueEnabled, exportEnabled, bulkEditEnabled)
    return {
      module: ModernAdminModule,
      global: options.global ?? false,
      imports: [
        DiscoveryModule,
        ...(queues.length
          ? [
              BullModule.registerQueue(
                ...queues.map((name) => ({ name, ...adminQueueOptions(name, options) })),
              ),
            ]
          : []),
      ],
      controllers: buildControllers(aiEnabled, exportEnabled, bulkEditEnabled),
      providers: buildProviders(aiEnabled, bullQueueEnabled, exportEnabled, bulkEditEnabled, [
        { provide: MODERN_ADMIN_OPTIONS, useValue: options },
        { provide: MODERN_ADMIN, useValue: admin },
      ]),
      exports: MODULE_EXPORTS,
    }
  }

  /**
   * Register one or more `AdminController` subclasses as admin resources.
   * Each class becomes a Nest provider so that `@Injectable` services
   * passed via `options.providers` (or imported via `options.imports`)
   * can be injected through the controller's constructor. The bootstrap
   * service later picks the controllers up via the Nest discovery API
   * and attaches them to the running ModernAdmin instance.
   *
   * Because controllers are constructed inside the synthetic feature
   * module returned here, supporting services must be declared in the
   * **same** scope — either inlined as `providers` on the forFeature
   * call or pulled in via `imports`. Declaring them on the outer
   * wrapper module is not enough; that module is one scope away from
   * the controllers and will trigger `UnknownDependenciesException`.
   *
   * ```ts
   * @Module({
   *   imports: [
   *     ModernAdminModule.forFeature([UsersAdminController], {
   *       providers: [MailerService],
   *     }),
   *   ],
   * })
   * export class UsersAdminModule {}
   * ```
   */
  static forFeature(
    controllers: Type<AdminController>[],
    options?: {
      imports?: DynamicModule['imports']
      providers?: Provider[]
    },
  ): DynamicModule {
    const controllerProviders: Provider[] = controllers.map((c) => ({
      provide: c,
      useClass: c,
    }))
    const extra = options?.providers ?? []
    return {
      module: ModernAdminFeatureModule,
      ...(options?.imports ? { imports: options.imports } : {}),
      providers: [...controllerProviders, ...extra],
      exports: controllerProviders,
    }
  }

  /**
   * Async variant: build the underlying ModernAdmin instance from a factory.
   *
   * Feature-equivalent to `forRoot`, with one thing the async shape cannot
   * infer: `aiAssistant`. Nest freezes `controllers` and `imports` when the
   * module is defined, so whether to mount the AI controller and register its
   * BullMQ queue has to be declared here, synchronously. It defaults to
   * `false` — previously the async path mounted the AI controller and required
   * a root `BullModule.forRoot()` even for hosts that never configured AI.
   */
  static forRootAsync(opts: {
    imports?: DynamicModule['imports']
    inject?: unknown[]
    useFactory: (...args: unknown[]) => ModernAdminModuleOptions | Promise<ModernAdminModuleOptions>
    global?: boolean
    /**
     * Mount the AI assistant controller + queue. Must match whether your
     * factory returns an `aiAssistant` block; when it does not, leave this
     * off. Requires a root `BullModule.forRoot()` in the host app.
     */
    aiAssistant?: boolean
    /** Queue driver used for the assistant. Defaults to the built-in BullMQ adapter. */
    aiAssistantQueue?: 'bullmq' | 'external'
    /** Register the export worker when the async factory configures background exports. */
    backgroundExport?: boolean
    /** Register the bulk-edit worker for the async factory. */
    bulkEdit?: boolean
  }): DynamicModule {
    const aiEnabled = opts.aiAssistant ?? false
    const bullQueueEnabled = opts.aiAssistantQueue !== 'external'
    const exportEnabled = opts.backgroundExport ?? false
    const bulkEditEnabled = opts.bulkEdit ?? false
    const optionsModule: DynamicModule = {
      module: ModernAdminOptionsModule,
      imports: opts.imports,
      providers: [
        {
          provide: MODERN_ADMIN_OPTIONS,
          useFactory: opts.useFactory,
          inject: opts.inject as never[],
        },
      ],
      exports: [MODERN_ADMIN_OPTIONS],
    }
    const queues = adminQueueNames(aiEnabled && bullQueueEnabled, exportEnabled, bulkEditEnabled)
    return {
      module: ModernAdminModule,
      global: opts.global ?? false,
      imports: [
        DiscoveryModule,
        ...(opts.imports ?? []),
        optionsModule,
        ...(queues.length
          ? [
              BullModule.registerQueueAsync(
                ...queues.map((name) => ({
                  name,
                  imports: [optionsModule],
                  inject: [MODERN_ADMIN_OPTIONS],
                  useFactory: (options: ModernAdminModuleOptions) =>
                    adminQueueOptions(name, options),
                })),
              ),
            ]
          : []),
      ],
      controllers: buildControllers(aiEnabled, exportEnabled, bulkEditEnabled),
      providers: buildProviders(aiEnabled, bullQueueEnabled, exportEnabled, bulkEditEnabled, [
        {
          provide: MODERN_ADMIN,
          useFactory: (resolved: ModernAdminModuleOptions) => {
            assertAiAssistantAgreement(aiEnabled, resolved)
            assertAiQueueAgreement(aiEnabled, bullQueueEnabled, resolved)
            if (exportEnabled !== (resolved.dataTransfer?.export !== undefined)) {
              throw new Error(
                'ModernAdminModule.forRootAsync backgroundExport must match dataTransfer.export',
              )
            }
            if (bulkEditEnabled !== (resolved.dataTransfer?.bulkEdit !== undefined)) {
              throw new Error(
                'ModernAdminModule.forRootAsync bulkEdit must match dataTransfer.bulkEdit',
              )
            }
            assertBulkEditOptions(resolved)
            return new ModernAdmin({
              ...resolved,
              features: deriveFeatures(resolved),
            })
          },
          inject: [MODERN_ADMIN_OPTIONS],
        },
      ]),
      exports: [...MODULE_EXPORTS.filter((token) => token !== MODERN_ADMIN_OPTIONS), optionsModule],
    }
  }
}

function assertAiQueueAgreement(
  aiEnabled: boolean,
  bullQueueEnabled: boolean,
  resolved: ModernAdminModuleOptions,
): void {
  if (!aiEnabled) return
  const hasExternalDispatcher = resolved.aiAssistant?.queue?.dispatcher !== undefined
  if (bullQueueEnabled === !hasExternalDispatcher) return
  throw new Error(
    hasExternalDispatcher
      ? translateServerMessage(
          undefined,
          'aiAssistant:error.externalQueueModeRequired',
          undefined,
          resolved.serverLocales,
        )
      : translateServerMessage(
          undefined,
          'aiAssistant:error.externalQueueDispatcherRequired',
          undefined,
          resolved.serverLocales,
        ),
  )
}

/**
 * `forRootAsync` decides whether to mount the AI controller synchronously,
 * while `deriveFeatures` reads the async-resolved options — so the two can
 * disagree, and a disagreement is invisible until a user clicks something.
 *
 * `flag=false, options set` renders the assistant in the SPA and 404s every
 * call to it; `flag=true, options absent` mounts a controller with no
 * configuration behind it. Both were possible silently, so fail at boot with
 * the one-line fix instead.
 */
function assertAiAssistantAgreement(aiEnabled: boolean, resolved: ModernAdminModuleOptions): void {
  const configured = resolved.aiAssistant !== undefined
  if (aiEnabled === configured) return
  throw new Error(
    configured
      ? translateServerMessage(
          undefined,
          'aiAssistant:error.asyncFlagRequired',
          undefined,
          resolved.serverLocales,
        )
      : translateServerMessage(
          undefined,
          'aiAssistant:error.asyncOptionsRequired',
          undefined,
          resolved.serverLocales,
        ),
  )
}

function assertBulkEditOptions(options: ModernAdminModuleOptions) {
  const transfer = options.dataTransfer
  if (
    transfer?.bulkEdit &&
    !transfer.bulkEdit.resolveCurrentAdmin &&
    !transfer.export?.resolveCurrentAdmin
  ) {
    throw new Error('Bulk edit requires a current admin resolver')
  }
}
