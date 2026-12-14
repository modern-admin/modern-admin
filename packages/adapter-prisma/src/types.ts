// Minimal structural types for the slice of Prisma we depend on. We do NOT
// import the user-generated PrismaClient type — adapters must remain
// schema-agnostic. The client is treated as a record of model delegates.

export interface PrismaModelDelegate {
  findMany(args?: unknown): Promise<unknown[]>
  findUnique(args: { where: Record<string, unknown> }): Promise<unknown | null>
  count(args?: { where?: Record<string, unknown> }): Promise<number>
  create(args: { data: Record<string, unknown> }): Promise<unknown>
  update(args: { where: Record<string, unknown>; data: Record<string, unknown> }): Promise<unknown>
  delete(args: { where: Record<string, unknown> }): Promise<unknown>
  deleteMany(args?: { where?: Record<string, unknown> }): Promise<{ count: number }>
  aggregate?(args: unknown): Promise<unknown>
  groupBy?(args: unknown): Promise<unknown[]>
}

export type PrismaClientLike = { [K: string]: any } & {
  $transaction?<T>(fn: (tx: PrismaClientLike) => Promise<T>): Promise<T>
}

/**
 * The subset of DMMF we read. Mirrors `@prisma/client/runtime`'s `DMMF.Model`
 * so a real DMMF object can be passed directly without conversion.
 */
export interface DmmfField {
  name: string
  /** Physical column name when the field carries `@map`. */
  dbName?: string | null
  nativeType?: readonly [string, readonly string[]] | null
  kind: 'scalar' | 'object' | 'enum' | 'unsupported'
  type: string
  isList: boolean
  isRequired: boolean
  isUnique: boolean
  isId: boolean
  isReadOnly: boolean
  hasDefaultValue: boolean
  relationName?: string
  relationFromFields?: readonly string[]
  relationToFields?: readonly string[]
}

export interface DmmfModel {
  schema?: string | null
  name: string
  dbName?: string | null
  fields: readonly DmmfField[]
  primaryKey?: { name: string | null; fields: readonly string[] } | null
  uniqueFields?: readonly (readonly string[])[]
  uniqueIndexes?: readonly { name: string | null; fields: readonly string[] }[]
}

export interface DmmfEnum {
  name: string
  values: readonly { name: string; dbName?: string | null }[]
}

export interface DmmfDatamodel {
  models: readonly DmmfModel[]
  enums?: readonly DmmfEnum[]
}

export interface DmmfDocument {
  datamodel: DmmfDatamodel
}

export interface PrismaResourceConfig {
  model: DmmfModel
  client: PrismaClientLike
  /** Optional enums for richer type info (mirrors `dmmf.datamodel.enums`). */
  enums?: readonly DmmfEnum[]
  /** Override the delegate key — defaults to `lowercaseFirst(model.name)`. */
  clientKey?: string
  /**
   * Database dialect. Defaults to `'pg'`. Drives time-series SQL
   * and gates Prisma's `mode: 'insensitive'` —
   * which only PostgreSQL and MongoDB accept, so on `'mysql'` / `'sqlite'`
   * string filters fall back to the database's own collation.
   */
  dialect?: PrismaDialect
  /**
   * Upper bound on the fallback page size when a query requires the model
   * delegate. Large windows are read to completion across multiple pages.
   * Database-side aggregation has no source row limit.
   */
  timeSeriesRowCap?: number
}

export type PrismaDialect = 'pg' | 'mysql' | 'sqlite'

export interface PrismaDatabaseConfig {
  client: PrismaClientLike
  dmmf: DmmfDocument
  /**
   * Database dialect, propagated to every resource this database creates.
   * Drives time-series SQL and whether string
   * filters may request Prisma's PostgreSQL-only `mode: 'insensitive'`.
   * Defaults to `'pg'` when omitted.
   */
  dialect?: PrismaDialect
}
