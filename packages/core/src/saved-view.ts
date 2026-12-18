import { z } from 'zod'
import { resourcePresentationZ } from './resource-views.js'
import { filterMapZ } from './filter/filter.js'

export const savedViewSettingsZ = z.strictObject({
  filters: filterMapZ.optional(),
  presentation: resourcePresentationZ.optional(),
  sortBy: z.string().min(1).optional(),
  direction: z.enum(['asc', 'desc']).optional(),
  perPage: z.number().int().min(1).max(200),
  columnOrder: z.array(z.string()),
  hiddenColumns: z.array(z.string()),
})

export const savedViewInputZ = z.strictObject({
  name: z.string().trim().min(1).max(100),
  settings: savedViewSettingsZ,
})

export type SavedViewSettings = z.infer<typeof savedViewSettingsZ>
export type SavedViewInput = z.infer<typeof savedViewInputZ>

export interface SavedView {
  id: string
  name: string
  visibility: 'personal' | 'shared'
  canManage: boolean
  canUpdate: boolean
  /** Null when the viewer cannot use every saved filter. */
  settings: SavedViewSettings | null
}

export interface SavedViewsResponse {
  views: SavedView[]
  canShare: boolean
}
