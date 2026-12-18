import {
  coerceScalar,
  isRangeValue,
  parseBetween,
  type Filter,
  type FilterElement,
  type FilterOperator,
  type FilterValue,
  type FindOptions,
} from '@modern-admin/core'
import { PrismaProperty } from './property.js'
import type { PrismaDialect } from './types.js'

/**
 * `mode: 'insensitive'` is a PostgreSQL/MongoDB-only Prisma feature — MySQL
 * and SQLite reject it outright. Every string clause below routes through
 * this so a non-Postgres `dialect` degrades to the database's own collation
 * (case-insensitive by default on MySQL, case-*sensitive* on SQLite) instead
 * of throwing.
 *
 * Spread into a clause: `{ contains: v, ...insensitive(dialect) }`.
 */
const insensitive = (dialect: PrismaDialect): { mode?: 'insensitive' } =>
  dialect === 'pg' ? { mode: 'insensitive' } : {}

/** Matches the default used across the adapter when no dialect is configured. */
const DEFAULT_DIALECT: PrismaDialect = 'pg'

/**
 * Whether Prisma accepts substring operators (`contains`, `startsWith`,
 * `endsWith`) on this column.
 *
 * The core property *type* is too narrow a signal here: a `String @id` is
 * surfaced as `uuid` by {@link PrismaProperty.resolveType} and FK columns as
 * `reference`, yet underneath both are plain `String` columns Prisma is happy
 * to match against. Gating on the taxonomy dropped those clauses silently, so
 * filtering a list by a pasted id returned the *unfiltered* list.
 *
 * Deliberately NOT used for `eq`/`neq`: those stay exact on non-string types.
 * The string branch may add `mode: 'insensitive'`, which costs the btree index on
 * the column — and equality on an id / FK is the hot path (every related-records
 * tab issues one). Substring matching can't use that index either way.
 */
const acceptsSubstringOps = (property: PrismaProperty | null): boolean => {
  if (property == null) return false
  if (property.type() === 'string') return true
  const field = property.field
  return field?.kind === 'scalar' && field.type === 'String'
}

/**
 * Build the Prisma `where` clause for a single filter element.
 *
 * When an explicit `operator` is set, it takes precedence over legacy
 * implicit behaviour. String operations add `mode: 'insensitive'` only on
 * dialects where Prisma supports it (PostgreSQL, MongoDB) — see
 * {@link insensitive}.
 */
const buildClause = (element: FilterElement, dialect: PrismaDialect): unknown => {
  const property = element.property as PrismaProperty | null
  const { value, operator } = element

  // ── Explicit operator ────────────────────────────────────────────────
  if (operator) {
    return buildOperatorClause(operator, value, property, dialect)
  }

  // ── Legacy implicit behaviour (backward compat) ──────────────────────
  if (Array.isArray(value)) {
    const list = value.map((v) => coerceScalar(v as FilterValue, property))
    if (property?.isArray()) return { hasSome: list }
    return { in: list }
  }

  if (isRangeValue(value)) {
    const clause: Record<string, unknown> = {}
    if (value.from !== undefined && value.from !== '') {
      clause.gte = coerceScalar(value.from, property)
    }
    if (value.to !== undefined && value.to !== '') {
      clause.lte = coerceScalar(value.to, property)
    }
    return Object.keys(clause).length ? clause : undefined
  }

  const coerced = coerceScalar(value, property)
  if (property?.isArray()) return { has: coerced }
  if (property && property.type() === 'string' && typeof coerced === 'string') {
    return { contains: coerced, ...insensitive(dialect) }
  }
  return { equals: coerced }
}

/**
 * Translate an explicit FilterOperator to a Prisma **field-level** where clause.
 * String comparisons request `mode: 'insensitive'` where the dialect allows.
 *
 * NOTE: `empty`, `nempty` and `nco` require top-level WHERE clauses (OR / NOT)
 * and are handled directly in {@link filterToWhere}. They never reach here.
 */
const buildOperatorClause = (
  operator: FilterOperator,
  value: FilterValue,
  property: PrismaProperty | null,
  dialect: PrismaDialect,
): unknown => {
  const isString = property != null && property.type() === 'string'
  const canSubstring = acceptsSubstringOps(property)
  const isArray = property?.isArray() ?? false

  // ── Scalar-list (e.g. `String[]`, `Int[]`) field semantics ──────────
  // Most scalar operators translate to element-wise list operators or are
  // not supported by Prisma. Surface what we can; drop the rest so the
  // adapter never produces an invalid where clause.
  if (isArray) {
    switch (operator) {
      case 'eq':
        return { has: coerceScalar(value, property) }
      case 'in': {
        if (Array.isArray(value)) {
          const list = value.map((v) => coerceScalar(v as FilterValue, property))
          // Empty selection ⇒ "no filter" (see scalar branch below).
          if (!list.length) return undefined
          return { hasSome: list }
        }
        return { hasSome: [coerceScalar(value, property)] }
      }
      // `co`/`sw`/`ew`/`gt`/`lt`/`between`/`neq` have no list equivalent
      // in Prisma. Dropping the clause is preferable to a 500.
      default:
        return undefined
    }
  }

  switch (operator) {
    case 'eq': {
      const coerced = coerceScalar(value, property)
      if (isString && typeof coerced === 'string') {
        return { equals: coerced, ...insensitive(dialect) }
      }
      return { equals: coerced }
    }
    case 'neq': {
      const coerced = coerceScalar(value, property)
      if (isString && typeof coerced === 'string') {
        // `notIn` + `mode` is valid at field level; `not: { equals, mode }` is NOT
        // because NestedStringFilter has no `mode`.
        return { notIn: [coerced], ...insensitive(dialect) }
      }
      return { not: coerced }
    }
    case 'co': {
      // `contains`/`startsWith`/`endsWith` are only valid on string columns.
      // Drop the clause on anything else instead of emitting an invalid
      // where that crashes Prisma.
      if (!canSubstring) return undefined
      const coerced = coerceScalar(value, property)
      return { contains: String(coerced), ...insensitive(dialect) }
    }
    case 'sw': {
      if (!canSubstring) return undefined
      const coerced = coerceScalar(value, property)
      return { startsWith: String(coerced), ...insensitive(dialect) }
    }
    case 'ew': {
      if (!canSubstring) return undefined
      const coerced = coerceScalar(value, property)
      return { endsWith: String(coerced), ...insensitive(dialect) }
    }
    case 'in': {
      if (Array.isArray(value)) {
        const list = value.map((v) => coerceScalar(v as FilterValue, property))
        // Empty selection ⇒ "no filter applied", matching the Drizzle
        // adapter. Without this guard Prisma executes `{ in: [] }` as
        // "match nothing", which surprised users who unchecked the last
        // item in the "Is one of" picker and expected the full list back.
        if (!list.length) return undefined
        return { in: list }
      }
      // Single string passed for `in` — coerce to single-element array
      const coerced = coerceScalar(value, property)
      return { in: [coerced] }
    }
    case 'gt': {
      const coerced = coerceScalar(value, property)
      return { gt: coerced }
    }
    case 'lt': {
      const coerced = coerceScalar(value, property)
      return { lt: coerced }
    }
    case 'between': {
      const { fromStr, toStr } = parseBetween(value)
      const clause: Record<string, unknown> = {}
      if (fromStr) clause.gte = coerceScalar(fromStr, property)
      if (toStr) {
        const upper = coerceScalar(toStr, property)
        // For date-only `yyyy-MM-dd` upper bounds on DateTime columns the
        // raw `new Date('2025-12-31')` lands at midnight UTC — excluding
        // everything timestamped later that day. Bump to end-of-day so the
        // user-visible "to 2025-12-31" actually includes 2025-12-31.
        if (
          upper instanceof Date &&
          /^\d{4}-\d{2}-\d{2}$/.test(toStr) &&
          (property?.type() === 'date' || property?.type() === 'datetime')
        ) {
          clause.lte = new Date(upper.getTime() + 24 * 60 * 60 * 1000 - 1)
        } else {
          clause.lte = upper
        }
      }
      return Object.keys(clause).length ? clause : undefined
    }
    default:
      return undefined
  }
}

/**
 * Convert a core Filter into a Prisma `where` object. Skips elements with no
 * matching property to avoid generating queries against unknown columns.
 *
 * Some operators (`empty`, `nempty`, `nco`) require top-level `OR` / `NOT`
 * clauses because Prisma only allows these at the `where` root — not inside
 * a field-level filter. These are collected separately and merged via `AND`.
 */
export const filterToWhere = (
  filter: Filter,
  dialect: PrismaDialect = DEFAULT_DIALECT,
): Record<string, unknown> => {
  const where: Record<string, unknown> = {}
  const topLevel: unknown[] = []
  const setClause = (path: string, value: unknown) => {
    if (Object.hasOwn(where, path)) topLevel.push({ [path]: value })
    else where[path] = value
  }
  const primaryPath = filter.resource
    .properties()
    .find((property) => property.isId())
    ?.path()

  filter.reduce<null>((_, element) => {
    if (!element.property) return null
    const { path, operator, value } = element
    const property = element.property as PrismaProperty | null
    const isString = property != null && property.type() === 'string'

    const isArray = property?.isArray() ?? false
    const isRequired = property?.field.isRequired === true && !isArray

    // ── Operators that need top-level WHERE clauses ──────────────────
    if (operator === 'empty') {
      if (isArray) {
        // Prisma's only valid empty-check for scalar lists; `null` is
        // rejected because list columns are non-nullable in Postgres.
        setClause(path, { isEmpty: true })
      } else if (isRequired && isString) {
        // A required string cannot be null, but it can still contain `''`.
        setClause(path, { equals: '', ...insensitive(dialect) })
      } else if (isRequired) {
        // `field: null` is invalid for required Prisma scalars and relations.
        // Express the impossible match through the model's primary key so
        // every required type (including JSON/reference fields) stays valid.
        setClause(primaryPath ?? path, { in: [] })
      } else if (isString) {
        topLevel.push({ OR: [{ [path]: null }, { [path]: '' }] })
      } else {
        topLevel.push({ [path]: null })
      }
      return null
    }
    if (operator === 'nempty') {
      if (isArray) {
        setClause(path, { isEmpty: false })
        return null
      }
      if (isRequired) {
        // Every required non-string value is inherently non-empty. Required
        // strings still need to exclude the representable empty string.
        if (isString) topLevel.push({ NOT: { [path]: '' } })
        return null
      }
      topLevel.push({ NOT: { [path]: null } })
      if (isString) topLevel.push({ NOT: { [path]: '' } })
      return null
    }
    if (operator === 'nco') {
      // `contains` is only defined on string columns; drop silently on
      // anything else so the request never 500s.
      if (!acceptsSubstringOps(property)) return null
      const coerced = coerceScalar(value, property)
      topLevel.push({ NOT: { [path]: { contains: String(coerced), ...insensitive(dialect) } } })
      return null
    }

    // ── Field-level clause ──────────────────────────────────────────
    // Relation (object-kind) fields don't support scalar operators like
    // `equals`. Translate a scalar value to {is: {relatedId: {equals: v}}}.
    if (property instanceof PrismaProperty && property.field.kind === 'object') {
      const relatedIdField = property.field.relationToFields?.[0] ?? 'id'
      // Drop empty strings — typically arrive when the user clears a
      // reference picker. `{equals: ''}` would otherwise crash on
      // UUID/Int FK columns.
      if (value == null || value === '') return null

      if (typeof value === 'object' && !Array.isArray(value)) {
        // Nested object value (e.g. `filters[author.name]=Alice` → Filter
        // unflattens to `{author: {name: 'Alice'}}`). Recurse: emit
        // `{is: {name: {contains: 'Alice', mode: 'insensitive'}}}`.
        const inner: Record<string, unknown> = {}
        for (const [innerKey, innerValue] of Object.entries(value as Record<string, unknown>)) {
          if (innerValue == null || innerValue === '') continue
          inner[innerKey] =
            typeof innerValue === 'string'
              ? { contains: innerValue, ...insensitive(dialect) }
              : { equals: innerValue }
        }
        if (Object.keys(inner).length === 0) return null
        setClause(path, { is: inner })
        return null
      }

      const coerced = coerceScalar(value as FilterValue, null)
      if (coerced != null && coerced !== '') {
        setClause(path, { is: { [relatedIdField]: { equals: coerced } } })
      }
      return null
    }

    const clause = buildClause(element, dialect)
    if (clause !== undefined) setClause(path, clause)
    return null
  }, null)

  if (topLevel.length === 0) return where
  return { AND: [where, ...topLevel] }
}

export const findOptionsToPrisma = (
  options: FindOptions,
): { take?: number; skip?: number; orderBy?: Record<string, 'asc' | 'desc'> } => {
  const out: { take?: number; skip?: number; orderBy?: Record<string, 'asc' | 'desc'> } = {}
  if (options.limit != null) out.take = options.limit
  if (options.offset != null) out.skip = options.offset
  if (options.sort?.sortBy) {
    out.orderBy = { [options.sort.sortBy]: options.sort.direction ?? 'asc' }
  }
  return out
}
