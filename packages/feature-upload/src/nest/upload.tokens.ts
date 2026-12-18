import type { IConfigStore } from '@modern-admin/core'

/**
 * DI tokens + option types shared between `ModernAdminUploadModule`,
 * `UploadController`, and the sweeper service.
 */

export const UPLOAD_MODULE_OPTIONS = Symbol.for('modern-admin.upload.module-options')

export interface ModernAdminUploadModuleOptions {
  /** Mark this module as global. Defaults to false. */
  global?: boolean
  /**
   * TTL applied to freshly uploaded files before the sweeper deletes them.
   * Default: 1 hour.  Files are confirmed (TTL becomes irrelevant) as soon
   * as the parent record is saved, via the action hooks installed by
   * `uploadFeature`.
   */
  pendingTtlMs?: number
  /**
   * Interval at which the sweeper runs. Default: 5 minutes.  Set to `0` to
   * disable the periodic sweeper entirely (the registry still works — entries
   * just never expire).
   */
  sweepIntervalMs?: number
  /**
   * Hard upper bound (bytes) on a single uploaded file, applied by the
   * multipart parser regardless of per-property `maxSize`. Files are buffered
   * in memory, so this caps memory use per request and blocks OOM-style DoS.
   * A property's own `maxSize` still applies when it is *smaller* than this.
   * Default: 25 MiB.
   */
  maxFileSize?: number
  /**
   * Maximum number of files accepted in a single multipart request for an
   * `isArray` property. Single-value properties always cap at 1. Default: 20.
   */
  maxFiles?: number
  /** Shared persistent store with atomic compare-and-set. Use the same store on every replica. */
  pendingStore?: IConfigStore
  /** Persistent catalog for properties that opt into a media library. */
  mediaLibraryStore?: IConfigStore
  /** Enable process-local cleanup for deployments with exactly one instance. */
  acknowledgeSingleInstance?: boolean
}
