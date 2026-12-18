import { createHash } from 'node:crypto'
import { ConflictException, NotFoundException } from '@nestjs/common'
import {
  dashboardBlobZ,
  EMPTY_DASHBOARD,
  uuidv7,
  stableStringify,
  valuesEqual,
  type DashboardBlob,
  type IConfigStore,
  type IDashboardStore,
} from '@modern-admin/core'
import { z } from 'zod'
import type { AnalyticsScheduler } from './analytics-scheduler.js'

export const dashboardConfigKey = 'dashboard:v1'
export const dashboardRevision = (raw: unknown) =>
  createHash('sha256')
    .update(stableStringify(raw ?? null))
    .digest('hex')
const draftZ = z.object({
  base: z.string(),
  applyRevision: z.uuid(),
  undoRevision: z.uuid(),
  before: dashboardBlobZ,
  after: dashboardBlobZ,
})
export type DashboardDraft = z.infer<typeof draftZ>
export type ReviewAction = 'apply' | 'discard' | 'undo'

// One private working copy per turn. Later tools see earlier edits, including
// when the model creates a tab and then places several panels in it.
export class DashboardDraftStore implements IDashboardStore {
  readonly staged = true
  private snapshot?: DashboardDraft
  constructor(private readonly config: IConfigStore) {}
  async load() {
    if (!this.snapshot) {
      const raw = await this.config.get('global', null, dashboardConfigKey)
      const before = raw == null ? EMPTY_DASHBOARD : dashboardBlobZ.parse(raw)
      this.snapshot = {
        base: dashboardRevision(raw),
        applyRevision: uuidv7(),
        undoRevision: uuidv7(),
        before,
        after: before,
      }
    }
    return this.snapshot.after
  }
  async save(_userId: string, blob: DashboardBlob) {
    await this.load()
    this.snapshot!.after = dashboardBlobZ.parse(JSON.parse(JSON.stringify(blob)))
  }
  draft() {
    const snapshot = this.snapshot
    if (!snapshot || snapshot.before === snapshot.after) return
    // Repeating a setting only bumps timestamps. Avoid an empty review card.
    const settings = (blob: DashboardBlob) =>
      [blob.groups, blob.charts].map((items) =>
        items.map(({ updatedAt: _, ...item }) => item).sort((a, b) => a.id.localeCompare(b.id)),
      )
    if (!valuesEqual(settings(snapshot.before), settings(snapshot.after))) return snapshot
  }
}

// Serialize decisions for one store instance. Dashboard writes also use the
// database's compare-and-set to fence writers on other replicas.
const queues = new WeakMap<IConfigStore, Promise<void>>()
export function withDashboardLock<T>(store: IConfigStore, operation: () => Promise<T>) {
  const next = (queues.get(store) ?? Promise.resolve()).then(operation)
  queues.set(
    store,
    next.then(
      () => {},
      () => {},
    ),
  )
  return next
}

export async function replaceDashboardConfig(
  store: IConfigStore,
  user: string | null,
  name: string,
  expected: unknown,
  value: unknown,
) {
  const scope = user === null ? 'global' : 'user'
  if (store.compareAndSet) {
    if (await store.compareAndSet(scope, user, name, expected, value)) return
  } else if (user !== null && valuesEqual(await store.get(scope, user, name), expected)) {
    await store.set(scope, user, name, value)
    return
  }
  throw new ConflictException()
}

type ReviewStatus = 'pending' | 'applied' | 'discarded' | 'undone' | 'stale'

// Only the server defines the surface and actions. User data is never parsed
// as component definitions, paths, function calls or event names.
function surface(surfaceId: string, status: ReviewStatus) {
  const actions = status === 'pending' ? ['apply', 'discard'] : status === 'applied' ? ['undo'] : []
  const root = {
    id: 'root',
    component: 'DashboardReview',
    status,
    ...Object.fromEntries(actions.map((name) => [name, { event: { name } }])),
  }
  return [
    {
      version: '1.0',
      createSurface: { surfaceId, catalogId: 'https://modern-admin.dev/a2ui/dashboard/v1.json' },
    },
    { version: '1.0', updateComponents: { surfaceId, components: [root] } },
  ]
}

export async function reviewDashboard(
  store: IConfigStore,
  analytics: AnalyticsScheduler | undefined,
  userId: string,
  taskId: string,
  snapshot: unknown,
  action?: ReviewAction,
) {
  const parsed = draftZ.safeParse(snapshot)
  if (!parsed.success) throw new NotFoundException()
  const { before, after, base, applyRevision, undoRevision } = parsed.data
  const decisionKey = 'dashboard-review:' + taskId
  return withDashboardLock(store, async () => {
    const [raw, decision] = await Promise.all([
      store.get('global', null, dashboardConfigKey),
      store.get('user', userId, decisionKey),
    ])
    const revision = (raw as { _revision?: string } | undefined)?._revision
    const applied = { ...after, _revision: applyRevision }
    const undone = { ...before, _revision: undoRevision }
    let status: ReviewStatus =
      decision === 'discard'
        ? 'discarded'
        : revision === applyRevision && valuesEqual(raw, applied)
          ? 'applied'
          : revision === undoRevision && valuesEqual(raw, undone)
            ? 'undone'
            : dashboardRevision(raw) === base
              ? 'pending'
              : 'stale'
    if (action) {
      if (status !== (action === 'undo' ? 'applied' : 'pending')) throw new ConflictException()
      // Only the request that reserved the decision may write the dashboard
      // or release the reservation if the write fails.
      if (action !== 'undo') {
        if (decision !== undefined && decision !== 'open') throw new ConflictException()
        await replaceDashboardConfig(store, userId, decisionKey, decision, action)
      }
      if (action === 'discard') status = 'discarded'
      else {
        const target = action === 'apply' ? applied : undone
        try {
          await replaceDashboardConfig(store, null, dashboardConfigKey, raw, target)
        } catch (error) {
          if (action === 'apply')
            await replaceDashboardConfig(store, userId, decisionKey, 'apply', 'open')
          throw error
        }
        analytics?.dashboardSaved(target.charts)
        status = action === 'apply' ? 'applied' : 'undone'
      }
    }
    return { before, after, status, messages: surface(taskId, status) }
  })
}
