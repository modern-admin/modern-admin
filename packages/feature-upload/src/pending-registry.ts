// Process-local pending uploads for deployments explicitly configured as single-instance.
import { UploadProviderRegistry } from './registry.js'

interface PendingEntry {
  /** Provider id used to look up the upload provider for `delete()`. */
  providerId: string
  /** Epoch ms after which the entry is eligible for sweep. */
  expiresAt: number
}

const _pending = new Map<string, PendingEntry>()

export const PendingUploadsRegistry = {
  /** Mark `key` as a freshly-uploaded, unconfirmed file. */
  track(key: string, providerId: string, ttlMs: number): void {
    _pending.set(key, { providerId, expiresAt: Date.now() + ttlMs })
  },

  /** Whether `key` is currently in the pending set (helper for tests / cancel). */
  has(key: string): boolean {
    return _pending.has(key)
  },

  /** Confirm one or more keys — they leave pending without being deleted. */
  confirm(keys: ReadonlyArray<string>): void {
    for (const k of keys) _pending.delete(k)
  },

  /**
   * Cancel a single pending key — deletes the file from storage and removes
   * the entry. No-op if the key is not pending (already confirmed or unknown).
   */
  async cancel(key: string): Promise<boolean> {
    const entry = _pending.get(key)
    if (!entry) return false
    _pending.delete(key)
    const cfg = UploadProviderRegistry.get(entry.providerId)
    if (!cfg) return false
    try {
      await cfg.provider.delete(key)
    } catch {
      // Non-fatal — best-effort cleanup.
    }
    return true
  },

  /**
   * Sweep expired entries — delete each from storage and from the registry.
   * Returns the number of files swept.
   */
  async sweep(now: number = Date.now()): Promise<number> {
    let swept = 0
    for (const [key, entry] of _pending) {
      if (entry.expiresAt <= now) {
        _pending.delete(key)
        const cfg = UploadProviderRegistry.get(entry.providerId)
        if (!cfg) continue
        try {
          await cfg.provider.delete(key)
          swept++
        } catch {
          // Non-fatal.
        }
      }
    }
    return swept
  },

  /** For test cleanup. */
  clear(): void {
    _pending.clear()
  },

  /** Number of currently-pending entries (for tests / introspection). */
  size(): number {
    return _pending.size
  },
}
