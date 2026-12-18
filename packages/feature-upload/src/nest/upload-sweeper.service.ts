import { MODERN_ADMIN, MemoryConfigStore, type ModernAdmin } from '@modern-admin/core'
import { Inject, Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common'
import { configurePendingUploads, sharedPendingUploads } from '../shared-pending-uploads.js'
import { configureMediaLibrary } from '../media-library.js'
import { UPLOAD_MODULE_OPTIONS, type ModernAdminUploadModuleOptions } from './upload.tokens.js'

const DEFAULT_SWEEP_INTERVAL_MS = 5 * 60 * 1000

@Injectable()
export class UploadSweeperService implements OnModuleInit, OnModuleDestroy {
  private timer: ReturnType<typeof setInterval> | null = null

  constructor(
    @Inject(MODERN_ADMIN) private readonly admin: ModernAdmin,
    @Inject(UPLOAD_MODULE_OPTIONS) private readonly options: ModernAdminUploadModuleOptions,
  ) {}

  onModuleInit(): void {
    if (this.options.mediaLibraryStore) {
      configureMediaLibrary(this.admin, this.options.mediaLibraryStore)
    }
    const store =
      this.options.pendingStore ??
      (this.options.acknowledgeSingleInstance ? new MemoryConfigStore() : undefined)
    if (store) configurePendingUploads(this.admin, store)
    const shared = sharedPendingUploads(this.admin)
    if (!shared) return
    const interval = this.options.sweepIntervalMs ?? DEFAULT_SWEEP_INTERVAL_MS
    if (interval <= 0) return
    let running = false
    this.timer = setInterval(async () => {
      if (running) return
      running = true
      try {
        await shared.sweep()
      } catch (error) {
        this.admin.logger.error('Pending upload cleanup failed', { error })
      } finally {
        running = false
      }
    }, interval)
    // Allow the Node.js process to exit even if the timer is still scheduled.
    if (typeof this.timer.unref === 'function') this.timer.unref()
  }

  onModuleDestroy(): void {
    if (this.timer) {
      clearInterval(this.timer)
      this.timer = null
    }
  }
}
