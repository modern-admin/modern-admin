import { analyticsOptionsZ } from '../analytics/rollup.js'
import { z } from 'zod'
import { propertyOptionsZ, type PropertyOptions } from './property-options.js'
import { actionOptionsZ } from './action-options.js'
import { resourceTenancyZ } from '../tenancy.js'
import { resourceViewsZ } from '../resource-views.js'

/**
 * Per-read-action cache override. `enabled: false` skips the cache for that
 * action regardless of strategy/TTL; `ttl` overrides the resolved value.
 */
export const cacheActionOptionsZ = z.object({
  enabled: z.boolean().optional(),
  /** TTL in seconds. Wins over the resource-level `ttl`. */
  ttl: z.number().int().nonnegative().optional(),
  /** Positive TTL jitter ratio. Set to `0` when the TTL boundary is semantic. */
  jitterRatio: z.number().min(0).max(1).optional(),
  /** Coordinate expensive misses across replicas when the provider supports locks. */
  crossReplicaLock: z.boolean().optional(),
})

export type CacheActionOptions = z.infer<typeof cacheActionOptionsZ>

/**
 * Strategy for read-action response caching at the resource level.
 *
 *  - `'ttl'` (default): use the configured TTL (resource-level or
 *    per-action). Standard cache-then-invalidate behaviour.
 *  - `'tag-only'`: TTL is effectively long-lived (30 days). Cache is
 *    kept until a mutation invalidates the tag. Use for reference
 *    data that changes rarely or only via the admin layer.
 *  - `'off'`: bypass the cache entirely (both reads and writes). The
 *    mutation hooks still invalidate tags so flipping back to `'ttl'`
 *    or `'tag-only'` later doesn't surface stale entries.
 */
export const cacheStrategyZ = z.enum(['ttl', 'tag-only', 'off'])

export type CacheStrategy = z.infer<typeof cacheStrategyZ>

/**
 * Per-resource cache configuration. Accepts a literal `false` as a
 * shorthand for `{ strategy: 'off' }`.
 *
 * Per-action overrides (`list`, `show`, `search`, `http`) win over the
 * resource-level `ttl` / `strategy`. The `http` slot governs the
 * NestJS-level response interceptor; the rest govern the action-level
 * cache that lives inside the read handlers. Nest scopes HTTP entries per
 * principal and conservatively bypasses them when an action or property has
 * a functional `isAccessible` rule, because replaying a filtered body would
 * otherwise skip request-time authorization.
 */
export const cacheOptionsObjectZ = z.object({
  strategy: cacheStrategyZ.optional(),
  /** Resource-level default TTL applied to every read action. Seconds. */
  ttl: z.number().int().nonnegative().optional(),
  /** Resource-level positive TTL jitter ratio. Defaults to 0.1. */
  jitterRatio: z.number().min(0).max(1).optional(),
  list: cacheActionOptionsZ.optional(),
  show: cacheActionOptionsZ.optional(),
  search: cacheActionOptionsZ.optional(),
  http: cacheActionOptionsZ.optional(),
})

export const cacheOptionsZ = z.union([z.literal(false), cacheOptionsObjectZ])

export type CacheOptions = z.infer<typeof cacheOptionsZ>

export const navigationZ = z
  .object({
    name: z.string().optional(),
    icon: z.string().optional(),
    /** Group label for the sidebar. */
    group: z.string().optional(),
  })
  .or(z.null())

/**
 * Describes a sibling resource whose records reference the current one
 * through `foreignKey`. The frontend renders one tab per entry on the show
 * page, listing matching records pre-filtered by the open record's id.
 */
export const relatedResourceZ = z.object({
  /** Target resource id (the one *containing* the foreign key). */
  resourceId: z.string(),
  /** Scalar FK path on the target resource that points back to us.
   * May traverse references: `postId.authorId` lists comments on our posts. */
  foreignKey: z.string(),
  /** Optional tab label override; falls back to the target resource name. */
  label: z.string().optional(),
})

export type RelatedResource = z.infer<typeof relatedResourceZ>

export const resourceOptionsZ = z.object({
  tenancy: resourceTenancyZ.optional(),
  /** Override sidebar / route id. Defaults to `resource.id()`. */
  id: z.string().optional(),
  /** Display name; defaults to a humanized id. */
  name: z.string().optional(),
  /** Property path to use as the record title in lists, breadcrumbs and
   *  audit logs. Overrides the automatic TITLE_COLUMN_NAMES detection. */
  titleProperty: z.string().optional(),
  navigation: navigationZ.optional(),
  /** Per-property overrides keyed by property path. */
  properties: z.record(z.string(), propertyOptionsZ).optional(),
  /** Per-action overrides; values get merged into BUILT_IN_ACTIONS. */
  actions: z.record(z.string(), actionOptionsZ).optional(),
  /** Listing defaults — props & sort. */
  listProperties: z.array(z.string()).optional(),
  /** Optional alternate layouts for the standalone resource list. */
  views: resourceViewsZ.optional(),
  showProperties: z.array(z.string()).optional(),
  /** Creation-form whitelist/order. Falls back to `editProperties`. */
  newProperties: z.array(z.string()).optional(),
  editProperties: z.array(z.string()).optional(),
  /** Filter fields, including scalar reference paths such as `postId.authorId.name`.
   * Relation fields infer the terminal type and appear only in the filter view. */
  filterProperties: z.array(z.string()).optional(),
  sort: z
    .object({
      sortBy: z.string(),
      direction: z.enum(['asc', 'desc']),
    })
    .optional(),
  /** Reverse 1:N relations to render as tabs on the show page. */
  relatedResources: z.array(relatedResourceZ).optional(),
  /** Master switch for the "Related records" section on the show page.
   *  Defaults to `true`. Set to `false` to hide the whole block — no tabs
   *  are rendered even if `relatedResources` is set or reverse relations
   *  are auto-discovered. Point-hide a single relation by hiding its
   *  to-many reference property from the `show` view instead. */
  showRelatedResources: z.boolean().optional(),
  /**
   * Server-side response cache configuration for this resource. See
   * `cacheOptionsZ` / `resolveResourceCacheConfig` for the resolution
   * rules. When omitted, defaults apply (TTL strategy, 5-minute TTL for
   * list/show/http, 60s for search).
   */
  cache: cacheOptionsZ.optional(),
  analytics: analyticsOptionsZ.optional(),
  optimisticLock: z.object({ field: z.string().min(1) }).optional(),
  recycleBin: z.object({ field: z.string().min(1) }).optional(),
})

export type ResourceOptions = Omit<z.infer<typeof resourceOptionsZ>, 'properties'> & {
  /** Per-property overrides keyed by property path. */
  properties?: Record<string, PropertyOptions>
}
