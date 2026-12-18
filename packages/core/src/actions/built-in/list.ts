import { calendarWindowZ, type CalendarWindow } from '../../resource-views.js'
import { Filter } from '../../filter/filter.js'
import { ValidationError } from '../../errors/validation-error.js'
import type { Action, ActionRequest, ActionContext, ListActionResponse } from '../action.js'
import { listTag } from '../cache-runtime.js'
import { actionCacheKey, listCacheKey } from '../cache-keys.js'
import { resolveResourceCacheConfig } from '../../decorators/cache-config.js'
import type { BaseRecord, BaseResource } from '../../adapters'
import { ForbiddenError, ResourceNotFoundError } from '../../errors'
import { resolveRelationFilters } from '../../filter/resolve-relations.js'

const DEFAULT_PER_PAGE = 20

/**
 * `Number('x')` is NaN, and `Math.max(1, NaN)` is NaN — which would reach the
 * adapter as an offset. Anything non-numeric falls back to the default.
 */
const positiveInt = (value: unknown, fallback: number): number => {
  const parsed = Number(value ?? fallback)
  return Number.isFinite(parsed) ? Math.max(1, Math.trunc(parsed)) : fallback
}

/**
 * Batch-populate scalar reference properties so the client doesn't fire one
 * `show` request per row to render reference cells. For each property whose
 * `reference()` resolves to another registered resource we collect the unique
 * foreign-key values across the page's records and fetch them in a single
 * `findMany`, then attach the result via `record.populate(path, related)`.
 *
 * Array references (m2m / reverse-to-many) are intentionally skipped — m2m
 * carries embedded id+extras objects in `params` already, and reverse-to-many
 * relations are surfaced through dedicated related-records tables.
 */
const populateReferences = async (
  records: BaseRecord[],
  resource: BaseResource,
  context: ActionContext,
): Promise<void> => {
  const { admin, currentAdmin, tenant } = context
  if (records.length === 0) return
  const refs = (
    tenant
      ? resource.decorate().properties.filter((property) => property.property.isStored())
      : resource.properties()
  ).filter((p) => p.reference() !== null && !p.isArray() && !p.isId())
  if (refs.length === 0) return

  await Promise.all(
    refs.map(async (prop) => {
      const referencedId = prop.reference()
      if (!referencedId) return
      const path = prop.path()
      const fields = resource.property(path)?.referenceFields()
      const ids = new Set<string>()
      for (const record of records) {
        const value = record.get(path)
        if (value == null || value === '') continue
        ids.add(String(value))
      }
      if (ids.size === 0) return
      let byId: Map<string, BaseRecord>
      try {
        const field = tenant
          ? admin.referenceLookupField(resource, path, referencedId)
          : fields?.length === 1
            ? fields[0]
            : undefined
        byId =
          field === null
            ? new Map()
            : await admin.loadReferences(referencedId, Array.from(ids), currentAdmin, field)
      } catch (error) {
        if (!(error instanceof ResourceNotFoundError || error instanceof ForbiddenError))
          throw error
        if (tenant) for (const record of records) delete record.params[path]
        return
      }
      for (const record of records) {
        const value = record.get(path)
        if (value == null || value === '') continue
        const found = byId.get(String(value))
        if (found) record.populate(path, found)
        else if (tenant) delete record.params[path]
      }
    }),
  )
}

const handler = async (
  request: ActionRequest,
  context: ActionContext,
): Promise<ListActionResponse> => {
  const { resource, cacheRuntime, admin } = context
  const query = request.query ?? {}
  const page = positiveInt(query.page, 1)
  const perPage = Math.min(200, positiveInt(query.perPage, DEFAULT_PER_PAGE))
  // `''` reaches here from `?sortBy=` — the Nest DTO types it `z.string()`,
  // which accepts the empty string. Treat it as "not specified" so a cleared
  // sort falls back to the resource default instead of failing validation.
  const querySortBy = (query.sortBy as string | undefined) || undefined
  const queryDirection = (query.direction as 'asc' | 'desc' | undefined) ?? undefined
  const filters = (query.filters as Record<string, unknown> | undefined) ?? {}

  // When the request doesn't pin a sort, fall back to the resource-level
  // default declared via `ResourceOptions.sort`. Treating it as an effective
  // sort (rather than only forwarding query params) means UI navigation,
  // direct API calls, and cache keys all see the same canonical order.
  const decorator = resource.decorate()
  const resourceId = context.tenant ? decorator.id : resource.id()

  // `isSortable` was a UI hint only: `sortBy` went from the query string
  // straight into the adapter's `orderBy`, so `?sortBy=passwordHash` (or the
  // name of a relation) reached the ORM and came back as a 500 naming an
  // internal field. Enforce the declared constraint at the one place every
  // transport funnels through. The resource-level default is host-configured
  // and deliberately not subject to this check.
  if (querySortBy != null) {
    // Same predicate the wire payload exposes as `PropertyJSON.isSortable`,
    // so the guard can never reject a column whose header the SPA renders as
    // sortable. Virtual, form-only properties declare `isSortable: false` at
    // construction for exactly this reason.
    const sortable = decorator.properties.filter((p) => p.isSortable()).map((p) => p.path())
    if (!sortable.includes(querySortBy)) {
      throw new ValidationError({
        sortBy: {
          type: 'invalid',
          message: `Cannot sort by "${querySortBy}". Sortable properties: ${sortable.join(', ') || '(none)'}.`,
        },
      })
    }
  }

  const presentation = query.presentation
  let calendar: (CalendarWindow & { path: string }) | undefined
  if (presentation === 'kanban' || presentation === 'calendar') {
    const allowed = await admin.accessiblePropertyPaths(resource, context.currentAdmin)
    const views = decorator.viewsFor(allowed)
    if (!views?.[presentation]) throw new ForbiddenError()
    if (presentation === 'calendar') {
      const window = calendarWindowZ.safeParse(query.calendarWindow)
      if (!window.success) {
        throw new ValidationError({
          calendarWindow: { type: 'invalid', message: 'validation:invalidDate' },
        })
      }
      calendar = { ...window.data, path: views.calendar!.dateProperty }
    }
  }

  const batch =
    request.listBatch ||
    request.listIds !== undefined ||
    presentation === 'kanban' ||
    presentation === 'calendar'
  const defaultSort = decorator.options.sort
  const idPath = batch
    ? resource
        .properties()
        .find((prop) => prop.isId())
        ?.path()
    : undefined
  const sortBy = querySortBy ?? calendar?.path ?? defaultSort?.sortBy ?? idPath
  const direction = querySortBy != null ? queryDirection : calendar ? 'asc' : defaultSort?.direction

  const filter = new Filter(filters, resource, { preserveRelationPaths: true })
  const cacheKey = listCacheKey(resourceId, {
    filters,
    page,
    perPage,
    ...(sortBy ? { sortBy } : {}),
    ...(direction ? { direction } : {}),
  })
  const cfg = resolveResourceCacheConfig(decorator.options, 'list')

  const read = async (): Promise<ListActionResponse> => {
    let resolvedFilter = await resolveRelationFilters(filter, context)
    if (resolvedFilter && request.listIds) {
      resolvedFilter =
        idPath && request.listIds.length
          ? resolvedFilter.withConstraints({
              [idPath]: { operator: 'in', values: [...request.listIds] },
            })
          : null
    }
    if (resolvedFilter && calendar) {
      const { from, until, path } = calendar
      resolvedFilter = resolvedFilter.withConstraints(
        { [path]: { operator: 'between', from } },
        { [path]: { operator: 'lt', value: until } },
      )
    }
    const sortOption =
      sortBy != null
        ? {
            sort: {
              sortBy,
              ...(direction ? { direction } : {}),
              ...(idPath && idPath !== sortBy ? { tieBreaker: idPath } : {}),
            },
          }
        : {}
    const [records, total]: [BaseRecord[], number] = resolvedFilter
      ? await Promise.all([
          resource.find(resolvedFilter, {
            limit: perPage,
            offset: (page - 1) * perPage,
            ...sortOption,
          }),
          resource.count(resolvedFilter),
        ])
      : [[], 0]

    await populateReferences(records, resource, context)
    if (context.action.name === 'trash') admin.rememberArchivePage(context, records)

    return {
      records: records.map((r) => r.toJSON()),
      meta: {
        total,
        page,
        perPage,
        ...(sortBy ? { sortBy } : {}),
        ...(direction ? { direction } : {}),
      },
    }
  }

  if (batch) return read()

  return cacheRuntime.read<ListActionResponse>(
    actionCacheKey(context, cacheKey),
    {
      // Relation membership and access depend on several resources. Resolve
      // afresh rather than storing an entry tagged only with this resource.
      enabled:
        cfg.enabled &&
        !filter.hasRelations() &&
        (!context.tenant ||
          !decorator.properties.some(
            (property) =>
              property.property.isStored() && !property.isArray() && property.reference() !== null,
          )),
      ttl: cfg.ttl,
      jitterRatio: cfg.jitterRatio,
      crossReplicaLock: cfg.crossReplicaLock,
      tags: admin.actionCacheTags(context, [listTag(resourceId)]),
      // A forced refresh reads past the cache. If the rows came back
      // different from what was cached, something wrote to the table
      // outside `invoke()` — every other cached page/filter/record of
      // this resource (and of resources embedding it) is suspect too.
      refresh: request.refresh === true,
      onChanged: () => admin.invalidateResourceCaches(resourceId, [], undefined, context.tenant),
    },
    read,
  )
}

export const listAction: Action<ListActionResponse> = {
  name: 'list',
  actionType: 'resource',
  isAccessible: true,
  isVisible: true,
  component: 'List',
  handler,
}
