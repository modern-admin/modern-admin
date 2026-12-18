import type { FilterMap } from './filter/filter.js'

export type BulkEditValue = string | number | boolean | null

export interface BulkEditInput {
  selection: { mode: 'all'; excludeIds: string[] } | { mode: 'selected'; ids: string[] }
  filters?: FilterMap
  changes: Record<string, BulkEditValue>
}

export interface BulkEditPreview {
  id: string
  matched: number
  skipped: number
  total: number
  expiresAt: number
  samples: Array<{
    id: string
    title?: string
    changes: Array<{ field: string; before: BulkEditValue; after: BulkEditValue }>
  }>
}

export type BulkEditOutcome =
  'updated' | 'conflict' | 'unavailable' | 'invalid' | 'unknown' | 'pending'

export interface BulkEditJob {
  id: string
  status: 'queued' | 'running' | 'cancelling' | 'completed' | 'cancelled' | 'failed'
  createdAt: number
  finishedAt?: number
  attempt?: number
  error?: 'accessChanged' | 'expired' | 'missingLock' | 'bulkFailed'
  total: number
  processed: number
  updated: number
  conflicts: number
  errors: number
}

export class BulkEditConflictError extends Error {
  constructor() {
    super('The record changed after the bulk edit preview')
    this.name = 'BulkEditConflictError'
  }
}
