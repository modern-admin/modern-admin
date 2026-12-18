/**
 * `m2mFeature` — local resource feature that adds a many-to-many relation
 * backed by a real junction table.
 *
 * Architecture:
 *
 *   Parent (e.g. posts) ──┐
 *                         │   localKey
 *                         ▼
 *                   Junction (e.g. postTags + extra fields)
 *                         ▲
 *                         │   foreignKey
 *   Reference (e.g. tags)─┘
 *
 * The junction is itself a regular `BaseResource` registered with the
 * admin. This feature wires three pieces of behaviour onto the parent:
 *
 *   1. A virtual property of `type: 'm2m'` that the UI/transports render
 *      as a multi-select editor (with extra-field rows when extras are
 *      configured).
 *   2. `after` hooks on `list`/`show`/`new`/`edit` that hydrate the
 *      parent's record params from junction rows on read, and persist
 *      junction-row diffs (insert / update / delete) on write.
 *   3. A `delete.after` hook that cleans up junction rows for the
 *      removed parent (gated by `cascadeDelete`).
 *
 * The implementation is **adapter-agnostic** — it relies only on
 * `BaseResource`'s public API (`find`, `findOne`, `create`, `update`,
 * `delete`, `transaction`).
 */

import {
  type ActionContext,
  type ActionRequest,
  type ActionResponse,
  appendAfterHook,
  type BaseRecord,
  type BaseResource,
  type FeatureFn,
  Filter,
  ForbiddenError,
  type ListActionResponse,
  type ModernAdmin,
  type ParamsType,
  type RecordActionResponse,
  type ResourceOptions,
  ValidationError,
} from '@modern-admin/core'
import {
  type M2MCustomData,
  type M2MItem,
  type M2MRelation,
  type M2MRelationInput,
  m2mRelationZ,
} from './types.js'

// ─── Hook chaining ───────────────────────────────────────────────────────────

type HookFn = (
  response: ActionResponse,
  request: ActionRequest,
  context: unknown,
) => ActionResponse | Promise<ActionResponse>

// ─── Helpers ─────────────────────────────────────────────────────────────────

const ctxAdmin = (context: unknown): ModernAdmin => (context as { admin: ModernAdmin }).admin

const scopedResource = (context: ActionContext, id: string): BaseResource =>
  context.tenant
    ? context.admin.resourceForPrincipal(id, context.currentAdmin)
    : context.admin.findResource(id)

const referenceRecords = async (context: ActionContext, resource: BaseResource, ids: string[]) =>
  context.tenant
    ? (
        await context.admin.loadReferences(resource.decorate().id, ids, context.currentAdmin)
      ).values()
    : resource.findMany(ids)

const JUNCTION_PAGE_SIZE = 1_000

const junctionRowsForParent = async (
  junction: BaseResource,
  localKey: string,
  parentId: string,
): Promise<BaseRecord[]> => {
  // Use Filter so adapter-specific WHERE clauses kick in (Prisma, Drizzle).
  // Post-filter the result in JS so adapters with looser semantics
  // (in-memory's substring match) still produce correct output.
  //
  // Paginate rather than pulling one huge page: a parent with more junction
  // rows than any single fixed limit would otherwise be silently truncated.
  const filter = new Filter({ [localKey]: parentId }, junction)
  const out: BaseRecord[] = []
  let offset = 0
  for (;;) {
    const batch = await junction.find(filter, { limit: JUNCTION_PAGE_SIZE, offset })
    for (const r of batch) {
      if (String(r.params[localKey]) === String(parentId)) out.push(r)
    }
    if (batch.length < JUNCTION_PAGE_SIZE) break
    offset += JUNCTION_PAGE_SIZE
  }
  return out
}

const buildItem = (junctionRow: BaseRecord, foreignKey: string, extraFields: string[]): M2MItem => {
  const item: M2MItem = { id: String(junctionRow.params[foreignKey] ?? '') }
  for (const f of extraFields) {
    if (f in junctionRow.params) item[f] = junctionRow.params[f]
  }
  return item
}

const parsePayloadItems = (
  payload: Record<string, unknown> | undefined,
  property: string,
): M2MItem[] | undefined => {
  if (!payload) return undefined
  const raw = (payload as Record<string, unknown>)[property]
  if (raw !== undefined) {
    if (raw === null) return []
    if (Array.isArray(raw)) return normaliseItems(raw)
    return undefined
  }
  // Form encodings flatten to e.g. `tags.0.id`, `tags.0.addedAt`.
  // Reassemble the array directly without depending on a generic
  // unflatten helper (`Record<index, Record<field, value>>` is enough).
  const prefix = `${property}.`
  const indices = new Map<number, Record<string, unknown>>()
  let any = false
  for (const key of Object.keys(payload)) {
    if (!key.startsWith(prefix)) continue
    any = true
    const tail = key.slice(prefix.length)
    const dot = tail.indexOf('.')
    if (dot < 0) continue
    const idxStr = tail.slice(0, dot)
    const field = tail.slice(dot + 1)
    if (!/^\d+$/.test(idxStr) || !field) continue
    const idx = Number(idxStr)
    const bucket = indices.get(idx) ?? {}
    bucket[field] = (payload as Record<string, unknown>)[key]
    indices.set(idx, bucket)
  }
  if (!any) return undefined
  const ordered = [...indices.entries()].sort((a, b) => a[0] - b[0]).map(([, v]) => v)
  return normaliseItems(ordered)
}

const normaliseItems = (raw: unknown[]): M2MItem[] => {
  const out: M2MItem[] = []
  for (const entry of raw) {
    if (entry === null || entry === undefined) continue
    if (typeof entry === 'string' || typeof entry === 'number') {
      out.push({ id: String(entry) })
      continue
    }
    if (typeof entry === 'object') {
      const obj = entry as Record<string, unknown>
      const id = obj.id ?? obj.value
      if (id === undefined || id === null || id === '') continue
      const item: M2MItem = { id: String(id) }
      for (const k of Object.keys(obj)) {
        if (k === 'id' || k === 'value') continue
        item[k] = obj[k]
      }
      out.push(item)
    }
  }
  return out
}

const applyDiff = async (
  junction: BaseResource,
  parentId: string,
  localKey: string,
  foreignKey: string,
  extraFields: string[],
  incoming: M2MItem[],
): Promise<void> => {
  const existing = await junctionRowsForParent(junction, localKey, parentId)
  const existingByForeign = new Map<string, BaseRecord>()
  for (const row of existing) {
    existingByForeign.set(String(row.params[foreignKey]), row)
  }
  const incomingForeignIds = new Set(incoming.map((i) => i.id))

  // Delete rows whose foreign-key is no longer in incoming.
  for (const [foreignId, row] of existingByForeign.entries()) {
    if (!incomingForeignIds.has(foreignId)) {
      await junction.delete(row.id())
    }
  }

  // Deduplicate incoming by foreign-id so two payload entries with the same
  // `id` don't insert two junction rows. When a duplicate appears later in
  // the list its extras override the earlier copy — last-write-wins.
  const incomingByForeign = new Map<string, M2MItem>()
  for (const item of incoming) {
    const prev = incomingByForeign.get(item.id)
    incomingByForeign.set(item.id, prev ? { ...prev, ...item } : item)
  }

  // Insert new + update extras for existing.
  for (const item of incomingByForeign.values()) {
    const row = existingByForeign.get(item.id)
    if (row) {
      if (extraFields.length > 0) {
        const updates: ParamsType = {}
        for (const f of extraFields) {
          if (f in item) updates[f] = item[f]
        }
        if (Object.keys(updates).length > 0) {
          await junction.update(row.id(), updates)
        }
      }
    } else {
      const data: ParamsType = {
        [localKey]: parentId,
        [foreignKey]: item.id,
      }
      for (const f of extraFields) {
        if (f in item) data[f] = item[f]
      }
      await junction.create(data)
    }
  }
}

const hydrateRecordParams = async (
  rec: { id: string; params: Record<string, unknown>; populated: Record<string, unknown> },
  context: ActionContext,
  relation: M2MRelation,
): Promise<void> => {
  const { property, through, localKey, foreignKey, reference, extraFields = [] } = relation
  let junction: BaseResource
  let referenceResource: BaseResource
  try {
    junction = scopedResource(context, through)
    referenceResource = scopedResource(context, reference)
  } catch {
    rec.params[property] = []
    return
  }
  const rows = await junctionRowsForParent(junction, localKey, rec.id)
  const items = rows.map((r) => buildItem(r, foreignKey, extraFields))
  if (items.length === 0) {
    rec.params[property] = []
    return
  }
  const refRecords = await referenceRecords(
    context,
    referenceResource,
    items.map((i) => i.id),
  )
  for (const ref of refRecords) {
    rec.populated[`${property}.${ref.id()}`] = ref.toJSON()
  }
  rec.params[property] = context.tenant
    ? items.filter((item) => Object.hasOwn(rec.populated, `${property}.${item.id}`))
    : items
}

/**
 * Batched list-mode hydration. Replaces N×2 SQL (one junction SELECT + one
 * reference findMany per record) with exactly 2 SQL per relation:
 *
 *   1. `SELECT … FROM junction WHERE localKey IN (parentId1, …)`
 *   2. `referenceResource.findMany(allForeignIds)` → `WHERE id IN (…)`
 *
 * Then groups results in JS and assigns `params` + `populated` per record.
 *
 * Falls back to per-record `hydrateRecordParams` if the resources cannot be
 * resolved, so the call site keeps a single error path.
 */
const hydrateListRecords = async (
  records: Array<{
    id: string
    params: Record<string, unknown>
    populated: Record<string, unknown>
  }>,
  context: ActionContext,
  relation: M2MRelation,
): Promise<void> => {
  if (records.length === 0) return
  const { property, through, localKey, foreignKey, reference, extraFields = [] } = relation
  let junction: BaseResource
  let referenceResource: BaseResource
  try {
    junction = scopedResource(context, through)
    referenceResource = scopedResource(context, reference)
  } catch {
    for (const rec of records) rec.params[property] = []
    return
  }

  const parentIds = records.map((r) => String(r.id))
  const filter = new Filter({ [localKey]: { operator: 'in', values: parentIds } }, junction)
  const allRows = await junction.find(filter, { limit: 100_000 })

  // Post-filter in JS: adapters with looser `in` semantics (none today, but
  // defensive) might over-match; this also drops any rows whose localKey
  // doesn't strictly equal one of the requested parentIds.
  const parentIdSet = new Set(parentIds)
  const rowsByParent = new Map<string, BaseRecord[]>()
  for (const row of allRows) {
    const pid = String(row.params[localKey] ?? '')
    if (!parentIdSet.has(pid)) continue
    const bucket = rowsByParent.get(pid)
    if (bucket) bucket.push(row)
    else rowsByParent.set(pid, [row])
  }

  // Build items per record and collect the union of foreign ids.
  const itemsByParent = new Map<string, M2MItem[]>()
  const allForeignIds = new Set<string>()
  for (const pid of parentIds) {
    const rows = rowsByParent.get(pid) ?? []
    const items = rows.map((r) => buildItem(r, foreignKey, extraFields))
    itemsByParent.set(pid, items)
    for (const it of items) allForeignIds.add(it.id)
  }

  // Single batch fetch of all referenced records across the page.
  const refRecords = allForeignIds.size
    ? await referenceRecords(context, referenceResource, Array.from(allForeignIds))
    : []
  const refJsonById = new Map<string, ReturnType<BaseRecord['toJSON']>>()
  for (const ref of refRecords) {
    refJsonById.set(String(ref.id()), ref.toJSON())
  }

  for (const rec of records) {
    const items = itemsByParent.get(String(rec.id)) ?? []
    rec.params[property] = context.tenant ? items.filter((item) => refJsonById.has(item.id)) : items
    for (const it of items) {
      const json = refJsonById.get(it.id)
      if (json) rec.populated[`${property}.${it.id}`] = json
    }
  }
}

// ─── Hooks ───────────────────────────────────────────────────────────────────

const buildReadHook =
  (relation: M2MRelation): HookFn =>
  async (response, request, context) => {
    const scoped = context as ActionContext
    const list = response as ListActionResponse
    const single = response as RecordActionResponse
    if (Array.isArray(list.records)) {
      // Batched: 2 SQL per relation regardless of page size.
      await hydrateListRecords(list.records, scoped, relation)
    } else if (single.record) {
      await hydrateRecordParams(single.record, scoped, relation)
    }
    return response
  }

const buildWriteHook =
  (relation: M2MRelation): HookFn =>
  async (response, request, context) => {
    const scoped = context as ActionContext
    // Both `new` (POST) and `edit` (PATCH) need diff application; only the
    // GET-rendered form variants and DELETE should be ignored here.
    if (request.method !== 'post' && request.method !== 'patch') return response
    const single = response as RecordActionResponse
    if (!single.record) return response
    const incoming = parsePayloadItems(request.payload, relation.property)
    if (incoming === undefined) {
      // Property absent from payload → no change. Still hydrate so the
      // response reflects the persisted state.
      await hydrateRecordParams(single.record, scoped, relation)
      return response
    }
    const admin = ctxAdmin(context)
    let junction: BaseResource
    try {
      junction = scopedResource(scoped, relation.through)
    } catch (error) {
      if (scoped.tenant) throw error
      return response
    }
    if (scoped.tenant) {
      if (!junction.tenantContext) throw new ForbiddenError()
      const ids = [...new Set(incoming.map((item) => item.id))]
      const visible = await admin.loadReferences(relation.reference, ids, scoped.currentAdmin)
      if (ids.some((id) => !visible.has(id))) {
        throw new ValidationError({
          [relation.property]: { type: 'foreignKey', message: 'Related record not found' },
        })
      }
    }
    const parentResource = (context as { resource: BaseResource }).resource
    // Atomicity holds when parent and junction share one DB client: the
    // adapters propagate the tx client via AsyncLocalStorage, so junction
    // writes inside this callback join the parent's transaction. With the
    // junction on a different client/DB the diff is applied best-effort.
    await parentResource.transaction(() =>
      applyDiff(
        junction,
        single.record.id,
        relation.localKey,
        relation.foreignKey,
        relation.extraFields ?? [],
        incoming,
      ),
    )
    // The junction rows were written directly (not via `invoke`), so the
    // junction resource's own response caches — and those of any other
    // resource hydrating from it — must be dropped here. The parent's
    // caches are re-invalidated centrally after all after-hooks run.
    const invalidate = () =>
      admin.invalidateResourceCaches(relation.through, [], undefined, scoped.tenant)
    if (scoped.afterCommit) scoped.afterCommit(invalidate)
    else await invalidate()
    await hydrateRecordParams(single.record, scoped, relation)
    return response
  }

const buildDeleteHook =
  (relation: M2MRelation): HookFn =>
  async (response, request, context) => {
    if ((context as ActionContext | undefined)?.resource?._decorated?.options.recycleBin)
      return response
    const id = request.params.recordId
    if (!id) return response
    const admin = ctxAdmin(context)
    const scoped = context as ActionContext
    let junction: BaseResource
    try {
      junction = scopedResource(scoped, relation.through)
    } catch (error) {
      if (scoped.tenant) throw error
      return response
    }
    // Bulk-delete via the resource contract: production adapters collapse
    // this into a single `DELETE … WHERE localKey = ?`, and the core default
    // paginates + chunks (no unbounded concurrent-delete storm, no silent cap).
    const filter = new Filter({ [relation.localKey]: String(id) }, junction)
    const deleted = await junction.deleteMany(filter)
    if (deleted > 0) {
      // Direct junction writes bypass `invoke` — drop the junction's own
      // response caches (and its dependents') explicitly.
      const invalidate = () =>
        admin.invalidateResourceCaches(relation.through, [], undefined, scoped.tenant)
      if (scoped.afterCommit) scoped.afterCommit(invalidate)
      else await invalidate()
    }
    return response
  }

// ─── Feature ─────────────────────────────────────────────────────────────────

/**
 * Build a `FeatureFn` for a single many-to-many relation. Compose multiple
 * calls on the same resource to expose multiple m2m properties.
 */
export const m2mFeature = (input: M2MRelationInput): FeatureFn => {
  const relation = m2mRelationZ.parse(input)
  const { property, through, localKey, foreignKey, reference, extraFields = [] } = relation

  const customData: M2MCustomData = {
    m2m: {
      reference,
      through,
      localKey,
      foreignKey,
      extraFields,
      ...(relation.picker ? { picker: relation.picker } : {}),
    },
  }

  const readHook = buildReadHook(relation)
  const writeHook = buildWriteHook(relation)
  const deleteHook = relation.cascadeDelete ? buildDeleteHook(relation) : null

  return (options: ResourceOptions): ResourceOptions => {
    const existingActions = (options.actions ?? {}) as Record<string, Record<string, unknown>>
    const existingProperties = options.properties ?? {}

    const propertyOverride = {
      ...(existingProperties[property] ?? {}),
      type: 'm2m' as const,
      reference,
      isArray: true,
      ...(relation.label ? { label: relation.label } : {}),
      custom: {
        ...((existingProperties[property]?.custom ?? {}) as Record<string, unknown>),
        ...customData,
      },
    }

    const overrides: Record<string, Record<string, unknown>> = {
      list: { ...existingActions.list, after: appendAfterHook(existingActions.list, readHook) },
      show: { ...existingActions.show, after: appendAfterHook(existingActions.show, readHook) },
      new: { ...existingActions.new, after: appendAfterHook(existingActions.new, writeHook) },
      edit: { ...existingActions.edit, after: appendAfterHook(existingActions.edit, writeHook) },
    }
    if (deleteHook) {
      overrides.delete = {
        ...existingActions.delete,
        after: appendAfterHook(existingActions.delete, deleteHook),
      }
    }

    return {
      ...options,
      properties: {
        ...existingProperties,
        [property]: propertyOverride,
      },
      actions: {
        ...existingActions,
        ...overrides,
      } as ResourceOptions['actions'],
    }
  }
}
