/** Date-ish heuristic for the dateField selector when adapter metadata is sparse. */
export function isDateProperty(p: { type?: string; path: string }): boolean {
  if (p.type === 'date' || p.type === 'datetime') return true
  const lower = p.path.toLowerCase()
  return lower.endsWith('at') || lower.endsWith('_at') || lower.endsWith('date')
}

/**
 * Properties that make sense as a `groupBy` axis: anything that resolves to
 * a discrete column value the adapter can group on. Virtual relation columns
 * (`type: 'reference'` with `isArray: false` and no FK suffix) carry full
 * record objects in their values and would serialise to `[object Object]` —
 * exclude them so the user picks the underlying FK column instead.
 */
export function isGroupable(p: { path: string; type?: string; isArray?: boolean }): boolean {
  if (isDateProperty(p)) return false
  if (p.type === 'reference' && !p.isArray) {
    // Allow scalar FK columns (named `*Id`/`*_id` with type 'reference' set
    // via adapter override) — they group cleanly to id strings. Reject virtual
    // relation fields whose values are objects.
    const path = p.path
    return path.endsWith('Id') || path.endsWith('_id')
  }
  if (p.type === 'json' || p.type === 'mixed') return false
  if (p.type === 'richtext' || p.type === 'markdown' || p.type === 'textarea') return false
  if (p.type === 'previewMedia' || p.type === 'file') return false
  return true
}

/**
 * Property is exposable as a filter. Excludes ids, array fields, free-form
 * blobs (json/mixed/richtext), media fields, and virtual relation columns
 * (we keep the underlying FK column so we don't list `authorId` and `author`
 * twice).
 */
export function isFilterable(p: {
  path: string
  type: string
  isId: boolean
  isArray: boolean
}): boolean {
  if (p.isId) return false
  if (p.isArray) return false
  if (p.type === 'json' || p.type === 'mixed') return false
  if (p.type === 'richtext' || p.type === 'markdown' || p.type === 'textarea') return false
  if (p.type === 'previewMedia' || p.type === 'file') return false
  // Drop virtual relation columns (full objects) — keep FK siblings instead.
  if (p.type === 'reference' && !p.isArray) {
    const path = p.path
    if (!(path.endsWith('Id') || path.endsWith('_id'))) return false
  }
  return true
}

/**
 * Resolve which resource to use for groupBy label resolution.
 *
 * 1. If the property itself is `type: 'reference'` (virtual relation field),
 *    use its `reference` resource id directly — same mechanism as the record
 *    title display in resource forms.
 * 2. If it is a raw FK column (e.g. `authorId`), look for a sibling property
 *    whose path is the FK name without the trailing `Id`/`_id` suffix AND
 *    has `reference` set. Covers the Prisma/Drizzle naming convention.
 */
export function resolveGroupByLabelResource(
  path: string,
  properties: ReadonlyArray<{ path: string; type: string; reference: string | null }>,
): string {
  if (!path) return ''
  const prop = properties.find((p) => p.path === path)
  if (!prop) return ''
  // Direct reference property (virtual relation).
  if (prop.reference) return prop.reference
  // FK column heuristic: strip Id / _id suffix and look for sibling.
  const base = prop.path.endsWith('_id')
    ? prop.path.slice(0, -3)
    : prop.path.endsWith('Id')
      ? prop.path.slice(0, -2)
      : ''
  if (base) {
    const sibling = properties.find((p) => p.path === base && p.reference)
    if (sibling?.reference) return sibling.reference
  }
  return ''
}

export function isChartMetricField(p: { type: string; isArray: boolean }): boolean {
  return !p.isArray && ['number', 'float', 'currency', 'money', 'boolean'].includes(p.type)
}
