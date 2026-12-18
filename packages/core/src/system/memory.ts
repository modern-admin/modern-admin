// In-memory implementations of the system ports.
//
// Used by tests, by zero-config demos, and as the default when the host
// hasn't wired a persistent adapter. Every store keeps a public `entries`
// (or equivalent) array for inspection.
//
// Not suitable for production: nothing here survives a process restart.

import { MemoryAnalyticsRollupStore } from '../analytics/rollup.js'
import { uuidv7 } from '../utils/uuid.js'
import { valuesEqual } from '../diff'
import { ConsoleLogger, type ILogger } from '../ports'

/** Applied by `IQueryableLogStore.list` when the caller passes no `limit`. */
const DEFAULT_LOG_LIST_LIMIT = 50
import type {
  ActionLogRetention,
  IAiTaskStore,
  ICacheStore,
  IConfigStore,
  HistoryRetention,
  IHistoryStore,
  ILogStore,
  ISystemStores,
  IWebhookStore,
  IQueryableLogStore,
} from './ports.js'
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

const nowIso = (): string => new Date().toISOString()

// ─── Log ──────────────────────────────────────────────────────────────────

export class MemoryLogStore implements IQueryableLogStore {
  public readonly entries: ActionLogEntry[] = []
  record(entry: ActionLogEntry): void {
    this.entries.push({ ...entry, id: entry.id ?? uuidv7() })
  }
  async list(filter: Parameters<IQueryableLogStore['list']>[0] = {}): Promise<ActionLogEntry[]> {
    let result = this.entries.slice()
    if (filter.tenantId) result = result.filter((e) => e.tenantId === filter.tenantId)
    if (filter.resourceId) result = result.filter((e) => e.resourceId === filter.resourceId)
    if (filter.recordId) result = result.filter((e) => e.recordId === filter.recordId)
    if (filter.userId) result = result.filter((e) => e.userId === filter.userId)
    if (filter.actions?.length) {
      const set = new Set(filter.actions)
      result = result.filter((e) => set.has(e.action))
    }
    if (filter.from) result = result.filter((e) => e.at >= filter.from!.getTime())
    if (filter.to) result = result.filter((e) => e.at <= filter.to!.getTime())
    if (filter.before != null) {
      const before = filter.before
      const beforeId = filter.beforeId
      result = result.filter(
        (e) =>
          e.at < before ||
          (beforeId !== undefined && e.at === before && String(e.id ?? '') < beforeId),
      )
    }
    // Ties broken by id (UUIDv7, so already time-ordered) to match the
    // Prisma store's `orderBy` and keep paging deterministic.
    result.sort((a, b) => {
      if (a.at !== b.at) return b.at - a.at
      const aId = String(a.id ?? '')
      const bId = String(b.id ?? '')
      return aId === bId ? 0 : aId < bId ? 1 : -1
    })
    if (filter.offset) result = result.slice(filter.offset)
    // Same default as the Prisma store. Diverging here would let a caller
    // pass its tests against an unbounded in-memory store and then silently
    // truncate in production.
    result = result.slice(0, filter.limit ?? DEFAULT_LOG_LIST_LIMIT)
    return result
  }
  async prune(retention: ActionLogRetention): Promise<number> {
    const { keepLast, keepDays } = retention
    if (keepLast === undefined && keepDays === undefined) return 0

    const doomed = new Set<ActionLogEntry>()
    if (keepDays !== undefined) {
      const cutoff = Date.now() - Math.max(0, keepDays) * 24 * 60 * 60 * 1000
      for (const entry of this.entries) {
        if (entry.at < cutoff) doomed.add(entry)
      }
    }

    if (keepLast !== undefined) {
      const keep = Math.max(0, Math.trunc(keepLast))
      const newestFirst = this.entries.slice().sort((a, b) => {
        if (a.at !== b.at) return b.at - a.at
        return String(b.id ?? '').localeCompare(String(a.id ?? ''))
      })
      for (const entry of newestFirst.slice(keep)) doomed.add(entry)
    }

    if (doomed.size === 0) return 0
    const kept = this.entries.filter((entry) => !doomed.has(entry))
    this.entries.length = 0
    this.entries.push(...kept)
    return doomed.size
  }
  clear(): void {
    this.entries.length = 0
  }
}

/**
 * Writes each action-log entry as one line. Defaults to the console (hence
 * the name), but takes any {@link ILogger} — pass the same one you gave
 * `ModernAdminOptions.logger` and the audit trail lands in the host's log
 * pipeline instead of bypassing it.
 */
export class ConsoleLogStore implements ILogStore {
  private readonly log: ILogger

  constructor(logger?: ILogger) {
    this.log = logger ?? new ConsoleLogger()
  }

  record(entry: ActionLogEntry): void {
    // Serialised into the message, not passed as structured context: a
    // context object goes through `util.inspect` at depth 2, which renders
    // anything nested inside `payload`/`result` as `[Object]` and stops the
    // line being machine-readable.
    this.log.info(`[modern-admin:action-log] ${JSON.stringify(entry)}`)
  }
}

// ─── Webhook ──────────────────────────────────────────────────────────────

export class MemoryWebhookStore implements IWebhookStore {
  public readonly webhooks: Webhook[] = []
  public readonly deliveries: WebhookDelivery[] = []
  private tenants?: Map<string, MemoryWebhookStore>

  forTenant(tenantId: string): IWebhookStore {
    this.tenants ??= new Map()
    let store = this.tenants.get(tenantId)
    if (!store) {
      store = new MemoryWebhookStore()
      this.tenants.set(tenantId, store)
    }
    return store
  }

  async list(): Promise<Webhook[]> {
    return this.webhooks.slice()
  }
  async get(id: string): Promise<Webhook | null> {
    return this.webhooks.find((w) => w.id === id) ?? null
  }
  async create(input: WebhookInput): Promise<Webhook> {
    const w: Webhook = {
      id: uuidv7(),
      name: input.name,
      url: input.url,
      events: input.events,
      resourceId: input.resourceId ?? null,
      enabled: input.enabled ?? true,
      headers: input.headers ?? {},
      filters: input.filters ?? {},
      payloadFields: input.payloadFields ?? [],
      ...(input.secret !== undefined ? { secret: input.secret } : {}),
      createdAt: nowIso(),
      updatedAt: nowIso(),
    }
    this.webhooks.push(w)
    return w
  }
  async update(id: string, patch: Partial<WebhookInput>): Promise<Webhook> {
    const idx = this.webhooks.findIndex((w) => w.id === id)
    if (idx < 0) throw new Error(`Webhook not found: ${id}`)
    const next: Webhook = {
      ...this.webhooks[idx]!,
      ...patch,
      ...(patch.resourceId !== undefined ? { resourceId: patch.resourceId ?? null } : {}),
      updatedAt: nowIso(),
    }
    this.webhooks[idx] = next
    return next
  }
  async delete(id: string): Promise<void> {
    const idx = this.webhooks.findIndex((w) => w.id === id)
    if (idx >= 0) this.webhooks.splice(idx, 1)
    for (let i = this.deliveries.length - 1; i >= 0; i--) {
      if (this.deliveries[i]!.webhookId === id) this.deliveries.splice(i, 1)
    }
  }
  async recordDelivery(
    delivery: Omit<WebhookDelivery, 'id' | 'createdAt'>,
  ): Promise<WebhookDelivery> {
    const d: WebhookDelivery = { ...delivery, id: uuidv7(), createdAt: nowIso() }
    this.deliveries.push(d)
    return d
  }
  async listDeliveries(webhookId: string, limit = 50): Promise<WebhookDelivery[]> {
    return this.deliveries
      .filter((d) => d.webhookId === webhookId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit)
  }
}

// ─── Config ───────────────────────────────────────────────────────────────

const configKey = (scope: ConfigScope, scopeId: string | null, key: string) =>
  `${scope}::${scopeId ?? '_'}::${key}`

export class MemoryConfigStore implements IConfigStore {
  public readonly entries = new Map<string, ConfigEntry>()
  async compareAndSet(
    scope: ConfigScope,
    scopeId: string | null,
    key: string,
    expected: unknown,
    value: unknown,
  ) {
    const current = this.entries.get(configKey(scope, scopeId, key))
    if (expected === undefined ? current !== undefined : !valuesEqual(current?.value, expected))
      return false
    await this.set(scope, scopeId, key, value)
    return true
  }
  async get(scope: ConfigScope, scopeId: string | null, key: string): Promise<unknown> {
    return this.entries.get(configKey(scope, scopeId, key))?.value
  }
  async set(
    scope: ConfigScope,
    scopeId: string | null,
    key: string,
    value: unknown,
  ): Promise<void> {
    this.entries.set(configKey(scope, scopeId, key), {
      scope,
      scopeId,
      key,
      value,
      updatedAt: nowIso(),
    })
  }
  async delete(scope: ConfigScope, scopeId: string | null, key: string): Promise<void> {
    this.entries.delete(configKey(scope, scopeId, key))
  }
  async list(scope: ConfigScope, scopeId: string | null): Promise<ConfigEntry[]> {
    return [...this.entries.values()].filter((e) => e.scope === scope && e.scopeId === scopeId)
  }
}

// ─── History ──────────────────────────────────────────────────────────────

/**
 * In-memory revision store.
 *
 * Lifecycle: instances are stateful — appended entries stay on `entries`
 * for the lifetime of the JS process, subject to the retention policy.
 * Hosts that wire this store as the default (e.g. tests / scaffolds
 * without a persistent backend) must reuse a single `MemoryHistoryStore`
 * across all consumers (the history feature, the controller, plugin) by
 * sharing the instance via DI / module-scope singleton. Spinning up
 * multiple instances yields divergent views.
 *
 * Retention: pass `keepLast` / `keepDays` to bound growth. Every record
 * stores two full snapshots per revision, so an unbounded store leaks
 * memory over the life of a long-running process. With no retention set
 * the store keeps everything (the historical behaviour) — appropriate
 * only for tests and short-lived demos.
 */
export class MemoryHistoryStore implements IHistoryStore {
  public readonly entries: HistoryEntry[] = []
  private readonly retention: HistoryRetention

  constructor(retention: HistoryRetention = {}) {
    this.retention = retention
  }

  async append(input: {
    resourceId: string
    recordId: string
    op: HistoryOp
    userId?: string
    snapshot: Record<string, unknown>
    snapshotBefore?: Record<string, unknown>
  }): Promise<HistoryEntry> {
    const e: HistoryEntry = {
      id: uuidv7(),
      resourceId: input.resourceId,
      recordId: input.recordId,
      op: input.op,
      ...(input.userId !== undefined ? { userId: input.userId } : {}),
      snapshot: input.snapshot,
      ...(input.snapshotBefore !== undefined ? { snapshotBefore: input.snapshotBefore } : {}),
      createdAt: nowIso(),
    }
    this.entries.push(e)
    this.enforce(this.retention)
    return e
  }

  async prune(retention: HistoryRetention): Promise<number> {
    return this.enforce(retention)
  }

  /**
   * Remove revisions that fall outside `retention`, mutating `entries` in
   * place. `keepDays` drops rows older than the cutoff across all records;
   * `keepLast` keeps only the newest N revisions per (resource, record).
   * Returns the number of revisions removed.
   */
  private enforce(retention: HistoryRetention): number {
    const { keepLast, keepDays } = retention
    if (keepLast === undefined && keepDays === undefined) return 0

    const doomed = new Set<string>()

    if (keepDays !== undefined) {
      const cutoff = Date.now() - keepDays * 24 * 60 * 60 * 1000
      for (const e of this.entries) {
        if (Date.parse(e.createdAt) < cutoff) doomed.add(e.id)
      }
    }

    if (keepLast !== undefined) {
      const byRecord = new Map<string, HistoryEntry[]>()
      for (const e of this.entries) {
        const key = `${e.resourceId} ${e.recordId}`
        ;(byRecord.get(key) ?? byRecord.set(key, []).get(key)!).push(e)
      }
      for (const group of byRecord.values()) {
        if (group.length <= keepLast) continue
        // `group` is in insertion order (oldest first); the tail is newest.
        // createdAt collides within a millisecond and our UUID v7 ids are
        // not monotonic within one, so array order is the only reliable
        // recency signal — keep the last `keepLast`, doom the rest.
        for (const e of group.slice(0, group.length - keepLast)) doomed.add(e.id)
      }
    }

    if (doomed.size === 0) return 0
    const kept = this.entries.filter((e) => !doomed.has(e.id))
    this.entries.length = 0
    this.entries.push(...kept)
    return doomed.size
  }
  async list(
    resourceId: string,
    recordId: string,
    options: { limit?: number; offset?: number } = {},
  ): Promise<HistoryEntry[]> {
    const limit = options.limit ?? 50
    const offset = options.offset ?? 0
    return this.entries
      .filter((e) => e.resourceId === resourceId && e.recordId === recordId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(offset, offset + limit)
  }
  async get(
    resourceId: string,
    recordId: string,
    revisionId: string,
  ): Promise<HistoryEntry | null> {
    return (
      this.entries.find(
        (e) => e.resourceId === resourceId && e.recordId === recordId && e.id === revisionId,
      ) ?? null
    )
  }
  async latest(resourceId: string, recordId: string): Promise<HistoryEntry | null> {
    const [first] = await this.list(resourceId, recordId, { limit: 1 })
    return first ?? null
  }
}

// ─── AI tasks ─────────────────────────────────────────────────────────────

export class MemoryAiTaskStore implements IAiTaskStore {
  public readonly tasks: AiTask[] = []
  /** Public buffer of stream events (named `eventLog` to avoid clashing
   *  with the `events()` method that satisfies `IAiTaskStore`). */
  public readonly eventLog: AiTaskEvent[] = []

  async enqueue(input: AiTaskInput): Promise<AiTask> {
    if (input.idempotencyKey) {
      // Keep lookup and insertion in the same tick, like a unique constraint.
      const existing = this.tasks.find((task) => task.idempotencyKey === input.idempotencyKey)
      if (existing) return existing
    }
    const t: AiTask = {
      id: uuidv7(),
      ...(input.idempotencyKey !== undefined ? { idempotencyKey: input.idempotencyKey } : {}),
      kind: input.kind,
      ...(input.resourceId !== undefined ? { resourceId: input.resourceId } : {}),
      ...(input.recordId !== undefined ? { recordId: input.recordId } : {}),
      ...(input.userId !== undefined ? { userId: input.userId } : {}),
      status: 'pending',
      input: input.input ?? {},
      progress: null,
      createdAt: nowIso(),
      updatedAt: nowIso(),
    }
    this.tasks.push(t)
    return t
  }
  async claim(id: string): Promise<AiTask | null> {
    const task = this.tasks.find((candidate) => candidate.id === id)
    if (!task || task.status !== 'pending') return null
    return this.updateStatus(id, { status: 'running', progress: 5 })
  }
  async get(id: string): Promise<AiTask | null> {
    return this.tasks.find((t) => t.id === id) ?? null
  }
  async getByIdempotencyKey(idempotencyKey: string): Promise<AiTask | null> {
    return this.tasks.find((task) => task.idempotencyKey === idempotencyKey) ?? null
  }
  async list(filter: Parameters<IAiTaskStore['list']>[0] = {}): Promise<AiTask[]> {
    return this.listByInput({}, filter)
  }
  async listByInput(
    input: Readonly<Record<string, string>>,
    filter: Parameters<IAiTaskStore['list']>[0] = {},
  ): Promise<AiTask[]> {
    const fields = Object.entries(input)
    let result = this.tasks.filter((task) =>
      fields.every(([key, value]) => task.input[key] === value),
    )
    if (filter.kind) result = result.filter((t) => t.kind === filter.kind)
    if (filter.idempotencyKey) {
      result = result.filter((t) => t.idempotencyKey === filter.idempotencyKey)
    }
    if (filter.status) {
      const list = Array.isArray(filter.status) ? filter.status : [filter.status]
      const set = new Set<AiTaskStatus>(list)
      result = result.filter((t) => set.has(t.status))
    }
    if (filter.userId) result = result.filter((t) => t.userId === filter.userId)
    if (filter.resourceId) result = result.filter((t) => t.resourceId === filter.resourceId)
    if (filter.createdAfter) {
      result = result.filter((task) => task.createdAt >= filter.createdAfter!)
    }
    result.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    if (filter.limit !== undefined) result = result.slice(0, filter.limit)
    return result
  }
  async updateStatus(
    id: string,
    patch: {
      status: AiTaskStatus
      progress?: number | null
      output?: Record<string, unknown>
      error?: string
      expectedStatus?: AiTaskStatus[]
    },
  ): Promise<AiTask> {
    const idx = this.tasks.findIndex((t) => t.id === id)
    if (idx < 0) throw new Error(`AI task not found: ${id}`)
    const prev = this.tasks[idx]!
    // Conditional write: leave the row untouched when the guard is not met.
    // The find + assignment run in a single synchronous tick, so this is atomic.
    if (patch.expectedStatus && !patch.expectedStatus.includes(prev.status)) return prev
    const next: AiTask = {
      ...prev,
      status: patch.status,
      ...(patch.progress !== undefined ? { progress: patch.progress } : {}),
      ...(patch.output !== undefined ? { output: patch.output } : {}),
      ...(patch.error !== undefined ? { error: patch.error } : {}),
      updatedAt: nowIso(),
      ...(patch.status === 'running' && !prev.startedAt ? { startedAt: nowIso() } : {}),
      ...(['succeeded', 'failed', 'cancelled'].includes(patch.status)
        ? { finishedAt: nowIso() }
        : {}),
    }
    this.tasks[idx] = next
    return next
  }
  async appendEvent(
    taskId: string,
    type: string,
    data: Record<string, unknown>,
  ): Promise<AiTaskEvent> {
    const e: AiTaskEvent = {
      id: uuidv7(),
      taskId,
      type,
      data,
      createdAt: nowIso(),
    }
    this.eventLog.push(e)
    return e
  }
  async events(taskId: string, sinceId?: string): Promise<AiTaskEvent[]> {
    const all = this.eventLog.filter((e) => e.taskId === taskId)
    if (!sinceId) return all
    const idx = all.findIndex((e) => e.id === sinceId)
    return idx < 0 ? all : all.slice(idx + 1)
  }
}

// ─── Cache ────────────────────────────────────────────────────────────────

interface CacheRow {
  entry: CacheEntry
  expiresAtMs: number | null
}

export class MemoryCacheStore implements ICacheStore {
  private readonly rows = new Map<string, CacheRow>()

  async get(key: string): Promise<CacheEntry | null> {
    const row = this.rows.get(key)
    if (!row) return null
    if (row.expiresAtMs !== null && row.expiresAtMs < Date.now()) {
      this.rows.delete(key)
      return null
    }
    return row.entry
  }
  async set(
    key: string,
    value: unknown,
    options: { ttlMs?: number; tags?: string[] } = {},
  ): Promise<void> {
    const now = Date.now()
    const expiresAtMs = options.ttlMs ? now + options.ttlMs : null
    const entry: CacheEntry = {
      key,
      value,
      tags: options.tags ?? [],
      expiresAt: expiresAtMs ? new Date(expiresAtMs).toISOString() : null,
      createdAt: this.rows.get(key)?.entry.createdAt ?? new Date(now).toISOString(),
      updatedAt: new Date(now).toISOString(),
    }
    this.rows.set(key, { entry, expiresAtMs })
  }
  async delete(key: string): Promise<void> {
    this.rows.delete(key)
  }
  async invalidateTags(tags: string[]): Promise<number> {
    if (!tags.length) return 0
    const set = new Set(tags)
    let removed = 0
    for (const [key, row] of this.rows) {
      if (row.entry.tags.some((t) => set.has(t))) {
        this.rows.delete(key)
        removed++
      }
    }
    return removed
  }
  async prune(): Promise<number> {
    const now = Date.now()
    let removed = 0
    for (const [key, row] of this.rows) {
      if (row.expiresAtMs !== null && row.expiresAtMs < now) {
        this.rows.delete(key)
        removed++
      }
    }
    return removed
  }
}

// ─── Facade ───────────────────────────────────────────────────────────────

/** Bundle of in-memory stores — handy for tests and zero-config demos. */
export function createMemorySystem(): ISystemStores & {
  log: MemoryLogStore
  webhook: MemoryWebhookStore
  config: MemoryConfigStore
  history: MemoryHistoryStore
  aiTask: MemoryAiTaskStore
  cache: MemoryCacheStore
} {
  const log = new MemoryLogStore()
  const webhook = new MemoryWebhookStore()
  const config = new MemoryConfigStore()
  const history = new MemoryHistoryStore()
  const aiTask = new MemoryAiTaskStore()
  const cache = new MemoryCacheStore()
  return {
    log,
    webhook,
    config,
    history,
    aiTask,
    cache,
    logStore: log,
    webhookStore: webhook,
    configStore: config,
    historyStore: history,
    aiTaskStore: aiTask,
    cacheStore: cache,
    analyticsRollupStore: new MemoryAnalyticsRollupStore(),
  }
}
