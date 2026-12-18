// Port interfaces for runtime subsystems persisted in the host database.
//
// Each port is a thin async CRUD surface — adapter packages
// (`@modern-admin/system-prisma`, `@modern-admin/system-drizzle`) implement
// them against the host's ORM client. Default no-op / in-memory variants
// live alongside the ports for tests and zero-config dev.
//
// `ILogStore` is the canonical home for the action-log sink (the Pro
// `@modern-admin-pro/feature-logging` plugin re-exports from here).

import type {
  ActionLogEntry,
  AiTask,
  AiTaskEvent,
  AiTaskInput,
  AiTaskStatus,
  CacheEntry,
  ConfigEntry,
  ConfigScope,
  HistoryEntry,
  HistoryOp,
  Webhook,
  WebhookDelivery,
  WebhookInput,
} from './schemas.js'

// ─── Logs ─────────────────────────────────────────────────────────────────

/**
 * Retention policy for the append-only action log.
 *
 * `keepLast` is global (across every resource/action), unlike history where
 * the same bound is applied independently to each record.
 */
export interface ActionLogRetention {
  /** Keep at most this many of the newest action-log entries overall. */
  keepLast?: number
  /** Drop entries older than this many days (relative to now). */
  keepDays?: number
}

/** Action log sink. See `ActionLogEntry` in `./schemas.js`. */
export interface ILogStore {
  record(entry: ActionLogEntry): void | Promise<void>
  /**
   * Enforce a retention policy. Optional for sinks that retain externally
   * (for example stdout or a hosted log pipeline).
   */
  prune?(retention: ActionLogRetention): Promise<number>
}

/** Optional history-style log readback (not all stores support it). */
export interface IQueryableLogStore extends ILogStore {
  list(filter?: {
    tenantId?: string
    resourceId?: string
    recordId?: string
    userId?: string
    actions?: string[]
    from?: Date
    to?: Date
    /**
     * Page size. Defaults to 50 in every shipped implementation — the audit
     * log is append-only and unbounded, so an implicit "all rows" default is
     * a memory hazard. Pass an explicit value to widen it.
     */
    limit?: number
    offset?: number
    /** Unix-ms part of the `(at, id)` cursor. */
    before?: number
    /**
     * Id part of the `(at, id)` cursor. When supplied with `before`, entries
     * at the same millisecond continue strictly after this id instead of
     * being skipped. Omit for the legacy timestamp-only behaviour.
     */
    beforeId?: string
  }): Promise<ActionLogEntry[]>
}

// ─── Webhooks ─────────────────────────────────────────────────────────────

export interface IWebhookStore {
  forTenant?(tenantId: string): IWebhookStore
  list(): Promise<Webhook[]>
  get(id: string): Promise<Webhook | null>
  create(input: WebhookInput): Promise<Webhook>
  update(id: string, patch: Partial<WebhookInput>): Promise<Webhook>
  delete(id: string): Promise<void>

  /** Append a delivery attempt. Returns the persisted row. */
  recordDelivery(delivery: Omit<WebhookDelivery, 'id' | 'createdAt'>): Promise<WebhookDelivery>
  listDeliveries(webhookId: string, limit?: number): Promise<WebhookDelivery[]>
}

// ─── Config ───────────────────────────────────────────────────────────────

export interface ConfigPageOptions {
  limit: number
  afterKey?: string
}

export interface IConfigStore {
  /** Atomically replace a matching JSON value. An undefined expectation means insert only. */
  compareAndSet?(
    scope: ConfigScope,
    scopeId: string | null,
    key: string,
    expected: unknown,
    value: unknown,
  ): Promise<boolean>
  get(scope: ConfigScope, scopeId: string | null, key: string): Promise<unknown>
  set(scope: ConfigScope, scopeId: string | null, key: string, value: unknown): Promise<void>
  delete(scope: ConfigScope, scopeId: string | null, key: string): Promise<void>
  list(scope: ConfigScope, scopeId: string | null): Promise<ConfigEntry[]>
  /** List at most limit rows in ascending key order, strictly after afterKey. */
  listPage?(
    scope: ConfigScope,
    scopeId: string | null,
    page: ConfigPageOptions,
  ): Promise<ConfigEntry[]>
}

// ─── History ──────────────────────────────────────────────────────────────

/**
 * Retention policy for a revision store. Bounds are optional and combine:
 * a revision is kept only if it satisfies every bound that is set. With no
 * bounds set the store keeps everything (unbounded growth — fine for tests,
 * not for long-lived processes).
 */
export interface HistoryRetention {
  /** Keep at most this many of the most recent revisions per record. */
  keepLast?: number
  /** Drop revisions older than this many days (relative to now). */
  keepDays?: number
}

export interface IHistoryStore {
  append(input: {
    resourceId: string
    recordId: string
    op: HistoryOp
    userId?: string
    snapshot: Record<string, unknown>
    snapshotBefore?: Record<string, unknown>
  }): Promise<HistoryEntry>

  list(
    resourceId: string,
    recordId: string,
    options?: { limit?: number; offset?: number },
  ): Promise<HistoryEntry[]>
  get(resourceId: string, recordId: string, revisionId: string): Promise<HistoryEntry | null>
  /** Latest revision for a record, or null if none exist. */
  latest(resourceId: string, recordId: string): Promise<HistoryEntry | null>
  /**
   * Enforce a retention policy, deleting revisions that fall outside it.
   * Returns the number of revisions removed. Optional — stores that manage
   * retention externally (e.g. a database TTL) may leave this unimplemented.
   */
  prune?(retention: HistoryRetention): Promise<number>
}

// ─── AI tasks ─────────────────────────────────────────────────────────────

export interface IAiTaskStore {
  /**
   * Enqueue a task. Implementations backed by the shipped schemas return the
   * existing row when the same `idempotencyKey` is submitted again.
   */
  enqueue(input: AiTaskInput): Promise<AiTask>
  /** Atomically transition a pending task to running. Returns null when another worker claimed it. */
  claim(id: string): Promise<AiTask | null>
  get(id: string): Promise<AiTask | null>
  getByIdempotencyKey?(idempotencyKey: string): Promise<AiTask | null>
  list(filter?: {
    kind?: string
    idempotencyKey?: string
    status?: AiTaskStatus | AiTaskStatus[]
    userId?: string
    resourceId?: string
    createdAfter?: string
    limit?: number
  }): Promise<AiTask[]>
  /** Match top-level string fields in the saved input before applying the list limit. */
  listByInput?(
    input: Readonly<Record<string, string>>,
    filter?: Parameters<IAiTaskStore['list']>[0],
  ): Promise<AiTask[]>

  /**
   * Update task status. `output`/`error` are written when terminal.
   *
   * When `expectedStatus` is set, the write is applied atomically only if the
   * task's current status is one of the listed values; otherwise it is a no-op.
   * Either way the current row is returned, so callers detect a rejected write
   * by comparing the returned `status` to the one they requested. Use it to
   * avoid resurrecting a task that was concurrently cancelled/finalized.
   */
  updateStatus(
    id: string,
    patch: {
      status: AiTaskStatus
      progress?: number | null
      output?: Record<string, unknown>
      error?: string
      expectedStatus?: AiTaskStatus[]
    },
  ): Promise<AiTask>

  /** Append a streaming event row for real-time UI updates. */
  appendEvent(taskId: string, type: string, data: Record<string, unknown>): Promise<AiTaskEvent>

  events(taskId: string, sinceId?: string): Promise<AiTaskEvent[]>
}

// ─── Cache (SQL fallback) ─────────────────────────────────────────────────

/**
 * SQL-backed cache. Distinct from `ICacheProvider` in
 * `@modern-admin/core/ports` (which is an in-process cache facade) — this
 * one persists rows so multi-node hosts can share cached values without
 * Redis. Implementations must honour `expiresAt` lazily on read.
 */
export interface ICacheStore {
  get(key: string): Promise<CacheEntry | null>
  set(key: string, value: unknown, options?: { ttlMs?: number; tags?: string[] }): Promise<void>
  delete(key: string): Promise<void>
  /** Invalidate every entry tagged with any of the given tags. */
  invalidateTags(tags: string[]): Promise<number>
  /** Drop expired rows. Implementations may run this on a schedule. */
  prune(): Promise<number>
}

// ─── Aggregate facade ─────────────────────────────────────────────────────

/**
 * What an adapter returns from `setupPrismaSystem` / `setupDrizzleSystem`.
 * Hosts wire individual stores into the corresponding subsystem options
 * (e.g. `actionLoggingPlugin({ store: system.logStore })`).
 */
export interface ISystemStores {
  analyticsRollupStore?: import('../analytics/rollup.js').IAnalyticsRollupStore
  logStore: IQueryableLogStore
  webhookStore: IWebhookStore
  configStore: IConfigStore
  historyStore: IHistoryStore
  aiTaskStore: IAiTaskStore
  cacheStore: ICacheStore
}
