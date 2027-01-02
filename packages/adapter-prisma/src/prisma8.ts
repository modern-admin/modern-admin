import { uuidv7 } from '@modern-admin/core'
import { all, and, not, or } from '@prisma/orm-postgres/orm-client'
import { param } from '@prisma/orm-postgres/runtime'
import sql, { type Sql } from 'sql-template-tag'
import { prisma8Metadata, type Prisma8Model } from './prisma8-metadata.js'
import type { DmmfDocument, PrismaClientLike } from './types.js'

type Row = Record<string, unknown>
type Condition = ReturnType<typeof all>
type Column = NonNullable<ReturnType<Prisma8Model['columns']['get']>>
type RawSql = (
  parts: TemplateStringsArray,
  ...values: unknown[]
) => {
  returns(codec: string): Condition
  returnsRow(spec: Row): { build(): unknown }
  affectedCount(): { build(): unknown }
}
type QueryTools = { fns: { raw: RawSql } }
type Filter = (model: Accessor, tools: QueryTools) => Condition
type Accessor = Record<
  string,
  Condition & {
    eq(value: unknown): Condition
    neq(value: unknown): Condition
    lt(value: unknown): Condition
    lte(value: unknown): Condition
    gt(value: unknown): Condition
    gte(value: unknown): Condition
    in(values: unknown[]): Condition
    notIn(values: unknown[]): Condition
    isNull(): Condition
    isNotNull(): Condition
    some(filter: Filter): Condition
    every(filter: Filter): Condition
    none(filter: Filter): Condition
    asc(): unknown
    desc(): unknown
  }
>

interface Collection {
  where(filter: Filter | Condition): Collection
  select(...fields: string[]): Collection
  orderBy(order: ((model: Accessor) => unknown)[]): Collection
  cursor(values: Row): Collection
  limit(limit: number): Collection
  offset(offset: number): Collection
  distinct(...fields: string[]): Collection
  all(): Promise<Row[]>
  first(): Promise<Row | null>
  create(data: Row): Promise<Row>
  createAndCount(data: Row[], options?: { onConflict: 'skip' }): Promise<number>
  updateFirst(data: Row): Promise<Row | null>
  updateAndCount(data: Row): Promise<number>
  deleteFirst(): Promise<Row | null>
  deleteAndCount(): Promise<number>
  upsert(args: { create: Row; update: Row; conflictOn: string[] }): Promise<Row>
  aggregate(spec: (agg: { count(): unknown }) => { count: unknown }): Promise<{ count: number }>
  groupBy(...fields: string[]): {
    aggregate(spec: (agg: { count(): unknown }) => Row): Promise<Row[]>
  }
}

interface Runtime {
  readonly orm: Record<string, Record<string, Collection>>
  readonly raw: { sql: RawSql }
  query(plan: unknown): Promise<{ data: Row }[]>
  execute(plan: unknown): Promise<unknown>
  transaction<T>(callback: (tx: Runtime) => Promise<T>): Promise<T>
}

interface QueryArgs {
  where?: Row
  select?: Record<string, boolean>
  orderBy?: Record<string, 'asc' | 'desc'> | Record<string, 'asc' | 'desc'>[]
  distinct?: string[]
  cursor?: Row
  take?: number
  skip?: number
}

type Models = Map<string, Prisma8Model>

function isObject(value: unknown): value is Row {
  return (
    value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype
  )
}

function invalid(message: string): Error {
  const error = new Error(message)
  error.name = 'PrismaClientValidationError'
  return error
}

function normalizeError(error: unknown): unknown {
  if (!error || typeof error !== 'object') return error
  const failure = error as {
    code?: string
    sqlState?: string
    constraint?: string
    column?: string
    cause?: { code?: string; constraint?: string; column?: string }
  }
  const state = failure.sqlState ?? failure.cause?.code
  const constraint = failure.constraint ?? failure.cause?.constraint
  const column = failure.column ?? failure.cause?.column
  if (state === '23505' || state === '23503' || state === '23001') {
    return Object.assign(new Error('PostgreSQL constraint violation', { cause: error }), {
      code: state === '23505' ? 'P2002' : 'P2003',
      meta: { driverAdapterError: { cause: { constraint: { index: constraint } } } },
    })
  }
  if (state === '23502' && column) return invalid(`Argument \`${column}\` is missing.`)
  if (
    state?.startsWith('22') ||
    state === '23514' ||
    failure.code === 'RUNTIME.ENCODE_FAILED' ||
    failure.code?.startsWith('ORM.')
  ) {
    return invalid('The supplied values do not match the model.')
  }
  return error
}

function requireRow(row: Row | null): Row {
  if (row !== null) return row
  throw Object.assign(new Error('Record not found'), { code: 'P2025' })
}

function template(strings: readonly string[]): TemplateStringsArray {
  return Object.assign([...strings], { raw: [...strings] })
}

function inputValue(column: Column, value: unknown): unknown {
  if (!column.codecId.endsWith('-date@1')) return value
  const date = (element: unknown) => (typeof element === 'string' ? new Date(element) : element)
  return column.many && Array.isArray(value) ? value.map(date) : date(value)
}

function fieldCondition(
  field: Accessor[string],
  column: Column,
  condition: unknown,
  raw: RawSql,
): Condition {
  const json = column.dataType === 'pg/jsonb' || column.dataType === 'pg/json'
  const filters = isObject(condition) ? condition : { equals: condition }
  const insensitive = filters.mode === 'insensitive'
  const text = column.dataType === 'pg/uuid' ? raw`${field}::text`.returns('pg/text@1') : field
  const results: Condition[] = []
  for (const [operator, value] of Object.entries(filters)) {
    if (operator === 'mode' || value === undefined) continue
    switch (operator) {
      case 'equals':
        if (value === null) results.push(field.isNull())
        else if (json || column.many) {
          results.push(
            raw`${field} = ${param(value, { codecId: column.codecId, ...(column.many ? { many: column.many } : {}) })}`.returns(
              'pg/bool@1',
            ),
          )
        } else if (insensitive && typeof value === 'string') {
          results.push(raw`lower(${text}) = lower(${value})`.returns('pg/bool@1'))
        } else results.push(field.eq(inputValue(column, value)))
        break
      case 'not':
        results.push(
          value === null
            ? field.isNotNull()
            : not(
                fieldCondition(
                  field,
                  column,
                  isObject(value) ? value : { equals: value, mode: filters.mode },
                  raw,
                ),
              ),
        )
        break
      case 'lt':
      case 'lte':
      case 'gt':
      case 'gte':
        results.push(field[operator](inputValue(column, value)))
        break
      case 'in':
      case 'notIn': {
        if (!Array.isArray(value)) throw invalid(`Expected an array for ${operator}`)
        if (value.length === 0) {
          results.push(
            operator === 'in' ? raw`false`.returns('pg/bool@1') : raw`true`.returns('pg/bool@1'),
          )
        } else if (insensitive && value.every((part) => typeof part === 'string')) {
          const matches = or(
            ...value.map((part) => raw`lower(${text}) = lower(${part})`.returns('pg/bool@1')),
          )
          results.push(operator === 'in' ? matches : not(matches))
        } else results.push(field[operator](value.map((entry) => inputValue(column, entry))))
        break
      }
      case 'contains':
      case 'startsWith':
      case 'endsWith': {
        if (typeof value !== 'string') throw invalid(`Expected a string for ${operator}`)
        const pattern = `${operator === 'startsWith' ? '' : '%'}${value}${operator === 'endsWith' ? '' : '%'}`
        results.push(
          insensitive
            ? raw`${text} ILIKE ${pattern}`.returns('pg/bool@1')
            : raw`${text} LIKE ${pattern}`.returns('pg/bool@1'),
        )
        break
      }
      case 'isEmpty':
        results.push(
          value
            ? raw`cardinality(${field}) = 0`.returns('pg/bool@1')
            : raw`cardinality(${field}) > 0`.returns('pg/bool@1'),
        )
        break
      case 'has':
      case 'hasSome':
      case 'hasEvery': {
        const values = operator === 'has' ? [value] : value
        if (!Array.isArray(values)) throw invalid(`Expected an array for ${operator}`)
        if (!values.length) {
          if (operator === 'hasSome') results.push(raw`false`.returns('pg/bool@1'))
          else results.push(raw`${field} IS NOT NULL`.returns('pg/bool@1'))
          break
        }
        const matches = values.map((entry) =>
          raw`${param(entry, { codecId: column.codecId })} = ANY(${field})`.returns('pg/bool@1'),
        )
        results.push(operator === 'hasEvery' ? and(...matches) : or(...matches))
        break
      }
      default:
        throw invalid(`Unsupported Prisma filter operator "${operator}"`)
    }
  }
  return results.length ? and(...results) : raw`true`.returns('pg/bool@1')
}

function filterFor(meta: Prisma8Model, models: Models, where: Row): Filter {
  return (fields, tools) => {
    const raw = tools.fns.raw
    const conditions: Condition[] = []
    for (const [name, value] of Object.entries(where)) {
      if (value === undefined) throw invalid(`Missing value for filter "${name}"`)
      if (name === 'OR' || name === 'AND' || name === 'NOT') {
        const branches = (Array.isArray(value) ? value : [value]).map((branch) => {
          if (!isObject(branch)) throw invalid(`Invalid ${name} filter`)
          return filterFor(meta, models, branch)(fields, tools)
        })
        if (name === 'OR') {
          conditions.push(branches.length ? or(...branches) : raw`false`.returns('pg/bool@1'))
        } else if (name === 'NOT') conditions.push(...branches.map((branch) => not(branch)))
        else conditions.push(...branches)
        continue
      }

      const column = meta.columns.get(name)
      if (column) {
        conditions.push(fieldCondition(fields[name]!, column, value, raw))
        continue
      }
      const relation = meta.relations.get(name)
      if (relation) {
        const field = fields[name]!
        const related = models.get(`${relation.namespace}.${relation.model}`)
        if (!related) throw invalid(`Missing model for relation "${name}"`)
        if (value === null) {
          conditions.push(field.none(filterFor(related, models, {})))
          continue
        }
        if (!isObject(value)) throw invalid(`Invalid filter for relation "${name}"`)
        const operator = ['some', 'every', 'none', 'is', 'isNot'].find((key) =>
          Object.hasOwn(value, key),
        )
        const nested = operator ? value[operator] : value
        const method =
          operator === 'every'
            ? 'every'
            : operator === 'none' || operator === 'isNot'
              ? 'none'
              : 'some'
        if (nested === null)
          conditions.push(
            field[method === 'none' ? 'some' : 'none'](filterFor(related, models, {})),
          )
        else if (isObject(nested))
          conditions.push(field[method](filterFor(related, models, nested)))
        else throw invalid(`Invalid filter for relation "${name}"`)
        continue
      }

      const keys = [meta.model.primaryKey?.fields ?? [], ...(meta.model.uniqueFields ?? [])].find(
        (keys) => keys.length > 1 && keys.join('_') === name,
      )
      if (keys && isObject(value) && keys.every((key) => value[key] !== undefined)) {
        conditions.push(
          filterFor(
            meta,
            models,
            Object.fromEntries(keys.map((key) => [key, value[key]])),
          )(fields, tools),
        )
      } else throw invalid(`Unknown filter "${name}" on ${meta.model.name}`)
    }
    return conditions.length ? and(...conditions) : raw`true`.returns('pg/bool@1')
  }
}

function uniqueWhere(meta: Prisma8Model, where: Row): readonly string[] | undefined {
  const keys = [meta.model.primaryKey?.fields ?? [], ...(meta.model.uniqueFields ?? [])]
  return keys.find((fields) => {
    if (!fields.length) return false
    const compound = fields.length > 1 ? where[fields.join('_')] : undefined
    const values = isObject(compound) ? compound : where
    return fields.every((field) => values[field] != null && !isObject(values[field]))
  })
}

function assertUniqueWhere(meta: Prisma8Model, where: Row = {}): void {
  const containsUnique = (scope: Row): boolean =>
    !!uniqueWhere(meta, scope) ||
    (Array.isArray(scope.AND) &&
      scope.AND.some((entry) => isObject(entry) && containsUnique(entry)))
  if (!containsUnique(where))
    throw invalid(`A unique record filter is required on ${meta.model.name}`)
}

function delegate(collection: Collection, meta: Prisma8Model, models: Models) {
  const select = (query: Collection, fields: QueryArgs['select']) => {
    if (!fields) return query
    return query.select(...Object.keys(fields).filter((key) => fields[key]))
  }
  const selectWhere = (where?: Row) =>
    where && Object.keys(where).length
      ? collection.where(filterFor(meta, models, where))
      : collection
  const whereWrite = (where?: Row) =>
    where && Object.keys(where).length
      ? collection.where(filterFor(meta, models, where))
      : collection.where(all())
  const writeData = (input: Row) =>
    Object.fromEntries(
      Object.entries(input).map(([field, value]) => {
        const column = meta.columns.get(field)
        return [field, column ? inputValue(column, value) : value]
      }),
    )
  const createData = (input: Row) => {
    const data = writeData(input)
    for (const field of meta.uuidDefaults) if (data[field] === undefined) data[field] = uuidv7()
    return data
  }
  const read = <T extends Row | null>(row: T): T => {
    if (row) {
      for (const [field, { many }] of meta.columns) {
        if (many && row[field] === null) (row as Row)[field] = []
      }
    }
    return row
  }
  const queryRows = async (args: QueryArgs = {}) => {
    let query = selectWhere(args.where)
    const order = Array.isArray(args.orderBy) ? args.orderBy : args.orderBy ? [args.orderBy] : []
    const orders = order.flatMap((entry) => Object.entries(entry))
    if (!orders.length && (args.take !== undefined || args.skip || args.cursor)) {
      for (const field of meta.model.primaryKey?.fields ?? []) orders.push([field, 'asc'])
    }
    if (orders.length) {
      query = query.orderBy(
        orders.map(
          ([field, direction]) =>
            (model) =>
              model[field]![direction](),
        ),
      )
    }
    if (args.cursor) {
      const fields = orders.map(([field]) => field)
      const cursor = await selectWhere(args.cursor)
        .select(...fields)
        .first()
      if (!cursor) return null
      query = query.cursor(cursor)
    }
    if (args.distinct?.length) query = query.distinct(...args.distinct)
    const offset = (args.skip ?? 0) - (args.cursor ? 1 : 0)
    if (offset > 0) query = query.offset(offset)
    if (args.take !== undefined) query = query.limit(args.take)
    return select(query, args.select)
  }

  const methods = {
    async findMany(args?: QueryArgs) {
      return (await (await queryRows(args))?.all())?.map(read) ?? []
    },
    async findFirst(args?: QueryArgs) {
      return read((await (await queryRows(args))?.first()) ?? null)
    },
    async findUnique({ where, select: fields }: QueryArgs) {
      assertUniqueWhere(meta, where)
      return read(await select(selectWhere(where), fields).first())
    },
    async findUniqueOrThrow(args: QueryArgs) {
      return requireRow(await methods.findUnique(args))
    },
    async count(args?: QueryArgs) {
      return (await selectWhere(args?.where).aggregate((agg) => ({ count: agg.count() }))).count
    },
    async groupBy({ by, where }: { by: string[]; where?: Row }) {
      return selectWhere(where)
        .groupBy(...by)
        .aggregate((agg) => ({ _count: agg.count() }))
    },
    async create({ data }: { data: Row }) {
      return read(await collection.create(createData(data)))
    },
    async createMany({ data, skipDuplicates }: { data: Row | Row[]; skipDuplicates?: boolean }) {
      const rows = (Array.isArray(data) ? data : [data]).map(createData)
      const count = await collection.createAndCount(
        rows,
        skipDuplicates ? { onConflict: 'skip' } : undefined,
      )
      return { count }
    },
    async update({ where, data }: { where: Row; data: Row }) {
      assertUniqueWhere(meta, where)
      return read(requireRow(await whereWrite(where).updateFirst(writeData(data))))
    },
    async updateMany({ where, data }: { where?: Row; data: Row }) {
      return { count: await whereWrite(where).updateAndCount(writeData(data)) }
    },
    async delete({ where }: { where: Row }) {
      assertUniqueWhere(meta, where)
      return read(requireRow(await whereWrite(where).deleteFirst()))
    },
    async deleteMany(args?: QueryArgs) {
      return { count: await whereWrite(args?.where).deleteAndCount() }
    },
    async upsert({ where, create, update }: { where: Row; create: Row; update: Row }) {
      const names = Object.keys(where)
      const conflictOn = uniqueWhere(meta, where)
      if (!conflictOn) throw invalid('An upsert requires a unique constraint')
      const compound = conflictOn.length > 1 ? where[conflictOn.join('_')] : undefined
      const key = isObject(compound) ? compound : where
      if (
        names.length !== (compound ? 1 : conflictOn.length) ||
        conflictOn.some(
          (field) => key[field] === undefined || !Object.is(create[field], key[field]),
        )
      ) {
        throw invalid('The upsert create values must match the unique filter')
      }
      return read(
        await collection.upsert({
          create: createData(create),
          update: writeData(update),
          conflictOn: [...conflictOn],
        }),
      )
    },
  }
  return {
    fields: Object.fromEntries(Array.from(meta.columns.keys(), (field) => [field, true])),
    ...Object.fromEntries(
      Object.entries(methods).map(([name, method]) => [
        name,
        async (args: never) => {
          try {
            return await method(args)
          } catch (error) {
            throw normalizeError(error)
          }
        },
      ]),
    ),
  }
}

/** Reuse the adapter and system stores' structural delegate API with a Prisma 8 PostgreSQL client. */
export function prisma8Client(
  db: { orm: object; contract: object },
  options: { rawAnalytics?: boolean } = {},
): {
  client: Prisma8Delegates
  dmmf: DmmfDocument
  readOnlyQuery(statement: string): Promise<Row[]>
} {
  const { datamodel, models } = prisma8Metadata(db.contract)
  const queryRaw = async (runtime: Runtime, statement: Sql) => {
    const statementParts = [...statement.strings]
    statementParts[0] = `SELECT to_jsonb(row) AS data FROM (${statementParts[0]}`
    // Keep the closing parenthesis outside any trailing SQL line comment.
    statementParts[statementParts.length - 1] += '\n) AS row'
    const values = statement.values.map((value: unknown) =>
      value instanceof Date ? param(value, { codecId: 'pg/timestamptz-date@1' }) : value,
    )
    const query = runtime.raw
      .sql(template(statementParts), ...values)
      .returnsRow({ data: 'pg/jsonb@1' })
      .build()
    return (await runtime.query(query)).map(({ data }) => data)
  }
  const connect = (runtime: Runtime): Prisma8Delegates => {
    const clients: PrismaClientLike = {}
    for (const meta of models.values()) {
      const { namespace, model } = meta
      const collection = runtime.orm[namespace]?.[model.name]
      if (!collection) continue
      const key = model.name[0]!.toLowerCase() + model.name.slice(1)
      if (Object.hasOwn(clients, key)) throw new Error(`Duplicate Prisma model delegate "${key}"`)
      clients[key] = delegate(collection, meta, models)
    }
    return Object.assign(clients, {
      $transaction: <T>(callback: (tx: Prisma8Delegates) => Promise<T>) =>
        runtime.transaction((tx) => callback(connect(tx))),
      ...(options.rawAnalytics
        ? { $queryRaw: (statement: Sql) => queryRaw(runtime, statement) }
        : {}),
    })
  }
  const runtime = db as unknown as Runtime
  return {
    client: connect(runtime),
    dmmf: { datamodel },
    async readOnlyQuery(statement) {
      // The supplied statement runs in a read-only transaction and never commits.
      const rollback = new Error('Read-only query complete')
      let rows: Row[] = []
      try {
        await runtime.transaction(async (tx) => {
          await tx.execute(tx.raw.sql`SET TRANSACTION READ ONLY`.affectedCount().build())
          rows = await queryRaw(tx, sql(template([statement.trim().replace(/;\s*$/, '')])))
          throw rollback
        })
      } catch (error) {
        if (error !== rollback) throw error
      }
      return rows
    },
  }
}

export type Prisma8Delegates = PrismaClientLike & {
  $transaction<T>(callback: (tx: Prisma8Delegates) => Promise<T>): Promise<T>
  $queryRaw?(statement: Sql): Promise<Row[]>
}
