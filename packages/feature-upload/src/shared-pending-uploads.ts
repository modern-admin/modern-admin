import { ValidationError, type IConfigStore, type ModernAdmin } from '@modern-admin/core'
import { z } from 'zod'
import { UploadProviderRegistry } from './registry.js'
import { isMediaLibraryKey } from './media-library.js'

const scope = 'resource'
const scopeId = 'modern-admin:pending-uploads'
const removedScopeId = 'modern-admin:removed-uploads'
const retryDelay = 5 * 60 * 1000
const sweepPageSize = 200
const uploadEntryZ = z.object({
  providerId: z.string(),
  key: z.string(),
  expiresAt: z.number(),
  state: z.enum(['pending', 'confirmed', 'deleting', 'removed']),
})
type UploadEntry = z.infer<typeof uploadEntryZ>

const entryKey = (providerId: string, key: string) => JSON.stringify([providerId, key])

/** All replicas must share a store with atomic compare-and-set. Storage keys must be unique. */
export class SharedPendingUploads {
  private readonly compareAndSet: NonNullable<IConfigStore['compareAndSet']>

  constructor(private readonly store: IConfigStore) {
    if (!store.compareAndSet) throw new Error('Pending uploads require atomic compare-and-set')
    this.compareAndSet = store.compareAndSet.bind(store)
  }

  async track(key: string, providerId: string, ttlMs: number): Promise<void> {
    const id = entryKey(providerId, key)
    const entry: UploadEntry = { key, providerId, expiresAt: Date.now() + ttlMs, state: 'pending' }
    if (
      (await this.store.get(scope, removedScopeId, id)) !== undefined ||
      !(await this.compareAndSet(scope, scopeId, id, undefined, entry))
    ) {
      throw new Error('Upload storage keys must be unique')
    }
  }

  /** Win against cleanup before handing the key to a database write. */
  async protect(key: string, providerId: string): Promise<boolean> {
    const id = entryKey(providerId, key)
    const raw = await this.store.get(scope, scopeId, id)
    if (raw === undefined) return this.isUntrackedFile(id)
    const entry = uploadEntryZ.parse(raw)
    if (entry.state === 'confirmed') return true
    if (entry.state !== 'pending') return false
    if (await this.compareAndSet(scope, scopeId, id, raw, { ...entry, state: 'confirmed' })) {
      return true
    }
    const current = await this.store.get(scope, scopeId, id)
    if (current === undefined) return this.isUntrackedFile(id)
    return uploadEntryZ.parse(current).state === 'confirmed'
  }

  async cancel(key: string, providerId: string): Promise<boolean> {
    const id = entryKey(providerId, key)
    const raw = await this.store.get(scope, scopeId, id)
    if (raw === undefined) return false
    const entry = uploadEntryZ.parse(raw)
    if (entry.state !== 'pending') return false
    return this.remove(id, entry, raw, Date.now())
  }

  async sweep(now = Date.now()): Promise<number> {
    let count = 0
    const store = this.store
    let entries = store.listPage
      ? await store.listPage(scope, scopeId, { limit: sweepPageSize })
      : await store.list(scope, scopeId)
    while (entries.length) {
      for (const { key: id, value } of entries) {
        const entry = uploadEntryZ.parse(value)
        if (entry.state === 'removed') {
          // Write the marker before dropping the pending entry so saves always
          // see at least one of them. Custom providers need no existence check.
          await this.compareAndSet(scope, removedScopeId, id, undefined, true)
          await store.delete(scope, scopeId, id)
        } else if (entry.state === 'confirmed') {
          if (entry.expiresAt <= now) await store.delete(scope, scopeId, id)
        } else if (entry.expiresAt <= now) {
          if (await this.remove(id, entry, value, now)) count++
        }
      }
      if (!store.listPage || entries.length < sweepPageSize) break
      entries = await store.listPage(scope, scopeId, {
        limit: sweepPageSize,
        afterKey: entries.at(-1)!.key,
      })
    }
    return count
  }

  private async isUntrackedFile(id: string): Promise<boolean> {
    // Existing and out-of-band files have no pending entry or removal marker.
    return (await this.store.get(scope, removedScopeId, id)) === undefined
  }

  private async remove(
    id: string,
    entry: UploadEntry,
    raw: unknown,
    now: number,
  ): Promise<boolean> {
    if (isMediaLibraryKey(entry.key)) return false
    const provider = UploadProviderRegistry.get(entry.providerId)?.provider
    if (!provider) return false
    const claimed = { ...entry, state: 'deleting', expiresAt: now + retryDelay }
    if (!(await this.compareAndSet(scope, scopeId, id, raw, claimed))) return false
    try {
      await provider.delete(entry.key)
    } catch {
      // The next sweep can retry after the claim expires.
      return false
    }
    // Keep a tombstone so a late form submission cannot attach the deleted key.
    await this.compareAndSet(scope, scopeId, id, claimed, { ...claimed, state: 'removed' })
    return true
  }
}

const sharedUploads = new WeakMap<ModernAdmin, SharedPendingUploads>()

export function configurePendingUploads(admin: ModernAdmin, store: IConfigStore): void {
  sharedUploads.set(admin, new SharedPendingUploads(store))
}

export function sharedPendingUploads(admin: ModernAdmin): SharedPendingUploads | undefined {
  return sharedUploads.get(admin)
}

/** Protect file keys from orphan cleanup before persisting a submitted property. */
export async function protectPendingUploadKeys(
  admin: ModernAdmin,
  field: string,
  providerId: string,
  keys: readonly string[],
): Promise<void> {
  const pending = sharedPendingUploads(admin)
  if (!pending) return
  for (const key of keys) {
    if (!(await pending.protect(key, providerId))) {
      const error = { message: 'common:uploadExpired', type: 'uploadExpired' }
      throw new ValidationError({ [field]: error }, error)
    }
  }
}
