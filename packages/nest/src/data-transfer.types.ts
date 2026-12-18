import { ForbiddenException } from '@nestjs/common'
import {
  ForbiddenError,
  requestedTenant,
  type CurrentAdmin,
  type ModernAdmin,
} from '@modern-admin/core'

export interface CsvImportResourceOptions {
  /** Database-backed, unique text or numeric property that identifies the same row across imports. */
  matchBy: string
  /** Normalize the key exactly as the resource's write hooks do. */
  normalizeKey?: (key: string) => string
}

export interface BackgroundExportOptions {
  /** Resolve the user's current roles and claims in the worker. Return null for inactive users. */
  resolveCurrentAdmin: (userId: string) => Promise<CurrentAdmin | null>
  /** Result retention in seconds. Defaults to 24 hours. */
  retentionSeconds?: number
}

export interface BulkEditOptions {
  /** Explicit allowlist of stored fields eligible for bulk edits, by resource id. */
  resources: Record<string, readonly string[]>
  /** Defaults to the background export principal resolver when configured. */
  resolveCurrentAdmin?: BackgroundExportOptions['resolveCurrentAdmin']
}

export interface DataTransferOptions {
  bulkEdit?: BulkEditOptions
  imports?: Record<string, CsvImportResourceOptions>
  export?: BackgroundExportOptions
}

export interface DataTransferRequest {
  currentAdmin: CurrentAdmin
  headers: Record<string, unknown>
}

export async function resolveTransferPrincipal(admin: ModernAdmin, request: DataTransferRequest) {
  if (!admin.options.tenancy) return request.currentAdmin
  try {
    const principal = await admin.resolveTenantPrincipal(
      request.currentAdmin,
      requestedTenant(request.headers),
    )
    if (principal) return principal
    throw new ForbiddenException()
  } catch (error) {
    if (error instanceof ForbiddenError) throw new ForbiddenException()
    throw error
  }
}
