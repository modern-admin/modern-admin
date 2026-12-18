// Builds a GraphQL schema dynamically from a ModernAdmin instance. Resources
// are not known at compile time, so we use the `graphql` library directly
// (rather than @nestjs/graphql code-first which expects classes) and emit one
// Type / WhereInput / Query / Mutation set per resource.

import {
  GraphQLError,
  GraphQLBoolean,
  GraphQLFloat,
  GraphQLID,
  GraphQLInputObjectType,
  GraphQLInt,
  GraphQLList,
  GraphQLNonNull,
  GraphQLObjectType,
  GraphQLScalarType,
  GraphQLSchema,
  GraphQLString,
  Kind,
  type GraphQLFieldConfig,
  type GraphQLFieldResolver,
  type GraphQLInputFieldConfig,
  type GraphQLInputType,
} from 'graphql'
import DataLoader from 'dataloader'
import {
  BUILT_IN_ACTIONS,
  ForbiddenError,
  RecordNotFoundError,
  RecordConflictError,
  type RecordJSON,
  type ActionDescriptor,
  type ActionRequest,
  type BaseProperty,
  type BaseResource,
  type CurrentAdmin,
  type IRealtimeBus,
  type ModernAdmin,
  type PropertyType,
  type FilterMap,
} from '@modern-admin/core'
import { GraphQLUpload } from './scalars.js'
import type {
  ExtensionContext,
  GraphqlExtensionFactory,
  GraphqlSchemaExtension,
} from './extensions.js'
import { createRealtimeAsyncIterator } from './subscription-iterator.js'

export interface GraphqlContext {
  admin: ModernAdmin
  currentAdmin?: CurrentAdmin
  loaders: Map<string, DataLoader<string, unknown>>
  /** Optional realtime bus — required for `*Events` subscriptions to resolve. */
  bus?: IRealtimeBus
  /** Set by the WebSocket server to verify the session again on delivery. */
  refreshPrincipal?: () => Promise<CurrentAdmin | undefined>
}

const GraphQLJSON = new GraphQLScalarType({
  name: 'JSON',
  description: 'Arbitrary JSON value',
  serialize: (v) => v,
  parseValue: (v) => v,
  parseLiteral(ast): unknown {
    switch (ast.kind) {
      case Kind.STRING:
      case Kind.BOOLEAN:
        return ast.value
      case Kind.INT:
      case Kind.FLOAT:
        return Number(ast.value)
      case Kind.NULL:
        return null
      case Kind.LIST:
        return ast.values.map((v) => GraphQLJSON.parseLiteral(v, undefined))
      case Kind.OBJECT: {
        const obj: Record<string, unknown> = {}
        for (const field of ast.fields) {
          obj[field.name.value] = GraphQLJSON.parseLiteral(field.value, undefined)
        }
        return obj
      }
      default:
        return null
    }
  },
})

const GraphQLDateTime = new GraphQLScalarType({
  name: 'DateTime',
  description: 'ISO-8601 date-time string',
  serialize: (v) => (v instanceof Date ? v.toISOString() : v),
  parseValue: (v) => (typeof v === 'string' ? new Date(v) : v),
  parseLiteral: (ast) => (ast.kind === Kind.STRING ? new Date(ast.value) : null),
})

const scalarFor = (type: PropertyType): GraphQLScalarType => {
  switch (type) {
    case 'number':
      return GraphQLInt
    case 'float':
    case 'currency':
      return GraphQLFloat
    case 'boolean':
      return GraphQLBoolean
    case 'date':
    case 'datetime':
      return GraphQLDateTime
    case 'json':
    case 'mixed':
    case 'key-value':
      return GraphQLJSON
    case 'reference':
      return GraphQLID
    default:
      return GraphQLString
  }
}

const idCapitalize = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1)

/** PascalCase a resource id so type names are valid GraphQL identifiers. */
const toTypeName = (id: string): string =>
  id
    .replace(/[^A-Za-z0-9]+(.)?/g, (_, c) => (c ? c.toUpperCase() : ''))
    .replace(/^(.)/, (c) => c.toUpperCase()) || 'Resource'

/** GraphQL field name for a custom action, e.g. `products` + `bulkReprice`
 *  → `productsBulkReprice`. Non-identifier characters in the action name are
 *  camel-cased away the same way resource ids are. */
const toActionFieldName = (lowerResourceId: string, actionName: string): string =>
  `${lowerResourceId}${toTypeName(actionName)}`

/**
 * Custom (non built-in) actions of a resource, keyed by GraphQL field name.
 * Built-ins are excluded — CRUD already covers them and `list`/`new`/`search`
 * /`values` are themselves `actionType: 'resource'`, so a naive filter by
 * type would re-expose them.
 */
const customActionsOf = (
  resource: BaseResource,
  lower: string,
): Array<{ fieldName: string; descriptor: ActionDescriptor }> => {
  const decorator = resource.decorate()
  const out: Array<{ fieldName: string; descriptor: ActionDescriptor }> = []
  for (const name of decorator.actions.keys()) {
    if (name in BUILT_IN_ACTIONS) continue
    const action = decorator.getAction(name)
    if (!action) continue
    out.push({ fieldName: toActionFieldName(lower, name), descriptor: action.toDescriptor() })
  }
  return out
}

/** Args a custom action takes, driven by its `actionType`. */
const actionArgs = (
  actionType: ActionDescriptor['actionType'],
): Record<string, { type: GraphQLInputType }> => {
  switch (actionType) {
    case 'record':
      return { id: { type: new GraphQLNonNull(GraphQLID) }, payload: { type: GraphQLJSON } }
    case 'bulk':
      return {
        ids: { type: new GraphQLNonNull(new GraphQLList(new GraphQLNonNull(GraphQLID))) },
        payload: { type: GraphQLJSON },
      }
    default:
      return { payload: { type: GraphQLJSON } }
  }
}

/** Turn GraphQL args into the `params` half of an ActionRequest. */
const actionParams = (
  resourceId: string,
  actionName: string,
  actionType: ActionDescriptor['actionType'],
  args: Record<string, unknown>,
): ActionRequest['params'] => {
  const params: ActionRequest['params'] = { resourceId, action: actionName }
  if (actionType === 'record' && args.id != null) params.recordId = String(args.id)
  if (actionType === 'bulk' && Array.isArray(args.ids)) {
    params.recordIds = (args.ids as unknown[]).map(String).join(',')
  }
  return params
}

const buildPropertyFields = (
  properties: BaseProperty[],
): Record<string, GraphQLFieldConfig<unknown, GraphqlContext>> => {
  const fields: Record<string, GraphQLFieldConfig<unknown, GraphqlContext>> = {}
  for (const p of properties) {
    if (p.subProperties().length > 0) continue
    const isId = p.isId()
    // M2M virtual property: surfaced as `[JSON!]` — each entry carries the
    // referenced record's id plus any junction extra fields. Keeping it as
    // JSON sidesteps generating per-junction object types while still
    // exposing the data verbatim to clients.
    if (p.type() === 'm2m') {
      fields[p.path()] = {
        type: new GraphQLList(new GraphQLNonNull(GraphQLJSON)),
        resolve: (src) => {
          const v = (src as Record<string, unknown> | undefined)?.[p.path()]
          return Array.isArray(v) ? v : []
        },
      }
      continue
    }
    const baseType: GraphQLScalarType = isId ? GraphQLID : scalarFor(p.type())
    // Ids and required (non-id) fields are non-null; everything else nullable.
    const nonNull = isId || p.isRequired()
    fields[p.path()] = {
      type: nonNull ? new GraphQLNonNull(baseType) : baseType,
      resolve: (src) => (src as Record<string, unknown> | undefined)?.[p.path()] ?? null,
    }
  }
  return fields
}

type WhereOperatorName =
  | 'equals'
  | 'notEquals'
  | 'contains'
  | 'notContains'
  | 'startsWith'
  | 'endsWith'
  | 'in'
  | 'greaterThan'
  | 'lessThan'
  | 'between'
  | 'isEmpty'

const whereOperator = {
  equals: 'eq',
  notEquals: 'neq',
  contains: 'co',
  notContains: 'nco',
  startsWith: 'sw',
  endsWith: 'ew',
  greaterThan: 'gt',
  lessThan: 'lt',
} as const

const buildWhereCriterionTypes = (): Record<string, GraphQLInputObjectType> => {
  const valueType = (
    name: string,
    scalar: GraphQLScalarType,
    fields: readonly WhereOperatorName[],
  ): GraphQLInputObjectType => {
    const rangeType = fields.includes('between')
      ? new GraphQLInputObjectType({
          name: name.replace(/Criterion$/, 'Range'),
          description: 'Inclusive range; at least one boundary should be provided.',
          fields: {
            from: { type: scalar, description: 'Inclusive lower boundary.' },
            to: { type: scalar, description: 'Inclusive upper boundary.' },
          },
        })
      : null
    return new GraphQLInputObjectType({
      name,
      description: 'Choose exactly one filter condition.',
      isOneOf: true,
      fields: () => {
        const out: Record<string, GraphQLInputFieldConfig> = {}
        for (const field of fields) {
          if (field === 'in') {
            out.in = {
              type: new GraphQLList(new GraphQLNonNull(scalar)),
              description: 'Match any value in this list.',
            }
          } else if (field === 'between') {
            out.between = {
              type: rangeType!,
              description: 'Match values inside the inclusive range.',
            }
          } else if (field === 'isEmpty') {
            out.isEmpty = {
              type: GraphQLBoolean,
              description: 'True matches empty values; false matches non-empty values.',
            }
          } else {
            out[field] = { type: scalar }
          }
        }
        return out
      },
    })
  }

  return {
    string: valueType('StringFilterCriterion', GraphQLString, [
      'equals',
      'notEquals',
      'contains',
      'notContains',
      'startsWith',
      'endsWith',
      'in',
      'isEmpty',
    ]),
    integer: valueType('IntegerFilterCriterion', GraphQLInt, [
      'equals',
      'notEquals',
      'greaterThan',
      'lessThan',
      'between',
      'isEmpty',
    ]),
    float: valueType('FloatFilterCriterion', GraphQLFloat, [
      'equals',
      'notEquals',
      'greaterThan',
      'lessThan',
      'between',
      'isEmpty',
    ]),
    boolean: valueType('BooleanFilterCriterion', GraphQLBoolean, [
      'equals',
      'notEquals',
      'isEmpty',
    ]),
    id: valueType('IdFilterCriterion', GraphQLID, ['equals', 'notEquals', 'in', 'isEmpty']),
    date: valueType('DateFilterCriterion', GraphQLString, [
      'equals',
      'notEquals',
      'greaterThan',
      'lessThan',
      'between',
      'isEmpty',
    ]),
  }
}

const criterionTypeFor = (
  property: BaseProperty,
  types: Record<string, GraphQLInputObjectType>,
): GraphQLInputObjectType => {
  if (property.isId() || property.reference()) return types.id!
  switch (property.type()) {
    case 'number':
      return types.integer!
    case 'float':
    case 'money':
    case 'currency':
      return types.float!
    case 'boolean':
      return types.boolean!
    case 'date':
    case 'datetime':
      return types.date!
    default:
      return types.string!
  }
}

const buildWhereInputFields = (
  properties: BaseProperty[],
  types: Record<string, GraphQLInputObjectType>,
): Record<string, GraphQLInputFieldConfig> => {
  const fields: Record<string, GraphQLInputFieldConfig> = {}
  for (const property of properties) {
    if (property.subProperties().length > 0) continue
    fields[property.path()] = {
      type: criterionTypeFor(property, types),
      description: `Filter ${property.path()}.`,
    }
  }
  return fields
}

const normalizeWhere = (where: unknown): FilterMap => {
  if (where === null || typeof where !== 'object' || Array.isArray(where)) return {}
  const filters: FilterMap = {}
  for (const [path, rawCriterion] of Object.entries(where)) {
    if (rawCriterion === null || typeof rawCriterion !== 'object' || Array.isArray(rawCriterion)) {
      continue
    }
    const entry = Object.entries(rawCriterion)[0] as [WhereOperatorName, unknown] | undefined
    if (!entry) continue
    const [name, value] = entry
    if (name === 'isEmpty') {
      filters[path] = { operator: value === true ? 'empty' : 'nempty' }
    } else if (name === 'in' && Array.isArray(value)) {
      filters[path] = {
        operator: 'in',
        values: value.filter(
          (item): item is string | number => typeof item === 'string' || typeof item === 'number',
        ),
      }
    } else if (name === 'between' && value !== null && typeof value === 'object') {
      const range = value as { from?: unknown; to?: unknown }
      filters[path] = {
        operator: 'between',
        ...(range.from != null ? { from: String(range.from) } : {}),
        ...(range.to != null ? { to: String(range.to) } : {}),
      }
    } else if (name in whereOperator) {
      filters[path] = {
        operator: whereOperator[name as keyof typeof whereOperator],
        value: value as string | number | boolean | null,
      }
    }
  }
  return filters
}

const buildCreateInputFields = (
  properties: BaseProperty[],
): Record<string, GraphQLInputFieldConfig> => {
  const fields: Record<string, GraphQLInputFieldConfig> = {}
  for (const p of properties) {
    if (p.isId() || p.subProperties().length > 0) continue
    if (p.type() === 'm2m') {
      // Accept an array of `{ id, ...extras }` items (or bare ids).
      fields[p.path()] = { type: new GraphQLList(GraphQLJSON) }
      continue
    }
    const base = scalarFor(p.type())
    fields[p.path()] = { type: p.isRequired() ? new GraphQLNonNull(base) : base }
  }
  return fields
}

const buildUpdateInputFields = (
  properties: BaseProperty[],
): Record<string, GraphQLInputFieldConfig> => {
  const fields: Record<string, GraphQLInputFieldConfig> = {}
  for (const p of properties) {
    if (p.isId() || p.subProperties().length > 0) continue
    if (p.type() === 'm2m') {
      fields[p.path()] = { type: new GraphQLList(GraphQLJSON) }
      continue
    }
    fields[p.path()] = { type: scalarFor(p.type()) }
  }
  return fields
}

const loaderFor = (ctx: GraphqlContext, resource: BaseResource): DataLoader<string, unknown> => {
  const id = resource.decorate().id
  let loader = ctx.loaders.get(id)
  if (!loader) {
    // Resolve each referenced record through `invoke('show')` rather than
    // `resource.findMany()` directly, so the api-key/role gates, `isAccessible`
    // and per-property redaction apply to reference expansions too (otherwise
    // `xxxRef` is an IDOR that leaks records — and unredacted columns — the
    // principal can't read). A record that's missing OR that the principal may
    // not access resolves to `null`, so the reference simply doesn't expand.
    // Per-request DataLoader still dedups repeated ids; we trade cross-id DB
    // batching for correct authorization (each `show` is cache-read-through).
    loader = new DataLoader<string, unknown>(async (ids) =>
      Promise.all(
        ids.map(async (i) => {
          try {
            const response = await ctx.admin.invoke(
              {
                params: { resourceId: id, recordId: String(i), action: 'show' },
                method: 'get',
              },
              ctx.currentAdmin,
            )
            const record = (response as { record?: RecordJSON }).record
            return record ? graphqlRecord(record) : null
          } catch (err) {
            if (err instanceof RecordNotFoundError || err instanceof ForbiddenError) return null
            throw err
          }
        }),
      ),
    )
    ctx.loaders.set(id, loader)
  }
  return loader
}

const attachReferenceResolvers = (
  type: GraphQLObjectType,
  resource: BaseResource,
  admin: ModernAdmin,
): void => {
  const fields = type.getFields()
  for (const property of resource.properties()) {
    const refId = property.reference()
    if (!refId) continue
    // M2M virtual properties carry `reference` for routing the editor, but
    // the value isn't a scalar FK — skip the auto-resolver.
    if (property.type() === 'm2m') continue
    const targetResource = admin.resources.find((r) => r.decorate().id === refId)
    if (!targetResource) continue
    // Augment the existing scalar field with a sibling-loaded reference.
    const refFieldName = `${property.path()}Ref`
    const targetType = (
      admin as unknown as { _gqlTypes?: Map<string, GraphQLObjectType> }
    )._gqlTypes?.get(refId)
    if (!targetType) continue
    const resolve: GraphQLFieldResolver<unknown, GraphqlContext> = async (src, _args, ctx) => {
      const fk = (src as Record<string, unknown>)[property.path()]
      if (fk == null) return null
      return loaderFor(ctx, targetResource).load(String(fk))
    }
    fields[refFieldName] = {
      name: refFieldName,
      description: `Resolved ${property.path()} reference to ${refId}`,
      type: targetType,
      args: [],
      resolve,
      deprecationReason: undefined,
      extensions: {},
      astNode: undefined,
    } as unknown as (typeof fields)[string]
  }
}

export interface BuildGraphqlSchemaOptions {
  /** Extra Query/Mutation fields (and named types) contributed by sibling
   * packages — see `GraphqlSchemaExtension`. Each entry may be a static
   * object or a factory that takes the shared `Upload` scalar. */
  extensions?: ReadonlyArray<GraphqlExtensionFactory>
}

const recordVersion = Symbol('recordVersion')
function graphqlRecord(record: Pick<RecordJSON, 'params' | 'version'>) {
  return record.version === undefined
    ? record.params
    : { ...record.params, [recordVersion]: record.version }
}

export const buildGraphqlSchema = (
  admin: ModernAdmin,
  options: BuildGraphqlSchemaOptions = {},
): GraphQLSchema => {
  const objectTypes = new Map<string, GraphQLObjectType>()
  const whereInputs = new Map<string, GraphQLInputObjectType>()
  const createInputs = new Map<string, GraphQLInputObjectType>()
  const updateInputs = new Map<string, GraphQLInputObjectType>()
  const whereCriterionTypes = buildWhereCriterionTypes()
  const resources = admin.options.tenancy
    ? admin.resources.filter((resource) => resource.decorate().options.tenancy?.mode !== 'platform')
    : admin.resources

  // First pass: object types so reference resolvers can target them.
  for (const resource of resources) {
    const id = resource.decorate().id
    const typeName = toTypeName(id)
    const policy = admin.options.tenancy ? resource.decorate().options.tenancy : undefined
    const lifecycle = resource.decorate().options
    const properties = resource
      .properties()
      .filter(
        (property) =>
          property.path() !== lifecycle.recycleBin?.field &&
          property.path() !== lifecycle.optimisticLock?.field,
      )
      .filter((property) => policy?.mode !== 'tenant' || property.path() !== policy.field)
    objectTypes.set(
      id,
      new GraphQLObjectType<unknown, GraphqlContext>({
        name: typeName,
        fields: () => ({
          ...buildPropertyFields(properties),
          ...(lifecycle.optimisticLock
            ? {
                modernAdminVersion: {
                  type: GraphQLString,
                  description:
                    'Version required by the next update. Reload the record after a conflict.',
                  resolve: (source: unknown) =>
                    (source as { [recordVersion]?: string })[recordVersion],
                },
              }
            : {}),
        }),
      }),
    )
    whereInputs.set(
      id,
      new GraphQLInputObjectType({
        name: `${typeName}WhereInput`,
        description: `Structured filters for ${typeName}. Conditions on different fields are combined with AND.`,
        fields: () => buildWhereInputFields(properties, whereCriterionTypes),
      }),
    )
    createInputs.set(
      id,
      new GraphQLInputObjectType({
        name: `${typeName}CreateInput`,
        fields: () => buildCreateInputFields(properties),
      }),
    )
    updateInputs.set(
      id,
      new GraphQLInputObjectType({
        name: `${typeName}UpdateInput`,
        fields: () => buildUpdateInputFields(properties),
      }),
    )
  }

  // Stash on admin so reference resolvers can find sibling types by id.
  ;(admin as unknown as { _gqlTypes?: Map<string, GraphQLObjectType> })._gqlTypes = objectTypes

  // Second pass: attach reference resolvers using the now-built object types.
  for (const resource of resources) {
    const id = resource.decorate().id
    const type = objectTypes.get(id)
    if (type) attachReferenceResolvers(type, resource, admin)
  }

  const queryFields: Record<string, GraphQLFieldConfig<unknown, GraphqlContext>> = {}
  const mutationFields: Record<string, GraphQLFieldConfig<unknown, GraphqlContext>> = {}
  const subscriptionFields: Record<string, GraphQLFieldConfig<unknown, GraphqlContext>> = {}

  // Shared RealtimeEvent object type — mirrors `IRealtimeBus`' RealtimeEvent
  // shape. Snapshot is exposed as JSON so we don't have to thread per-resource
  // unions through the schema.
  const RealtimeEventType = new GraphQLObjectType<unknown, GraphqlContext>({
    name: 'RealtimeEvent',
    description: 'Resource lifecycle event broadcast by the realtime bus.',
    fields: () => ({
      kind: {
        type: new GraphQLNonNull(GraphQLString),
        description: 'One of "created" | "updated" | "deleted" | "taskUpdated".',
        resolve: (src) => (src as { kind?: string }).kind ?? null,
      },
      resourceId: {
        type: new GraphQLNonNull(GraphQLString),
        resolve: (src) => (src as { resourceId?: string }).resourceId ?? null,
      },
      recordId: {
        type: GraphQLString,
        resolve: (src) => (src as { recordId?: string }).recordId ?? null,
      },
      record: {
        type: GraphQLJSON,
        resolve: (src) => (src as { record?: unknown }).record ?? null,
      },
      actorId: {
        type: GraphQLString,
        resolve: (src) => (src as { actorId?: string }).actorId ?? null,
      },
      at: {
        type: new GraphQLNonNull(GraphQLFloat),
        description: 'Server timestamp in ms since epoch.',
        resolve: (src) => (src as { at?: number }).at ?? 0,
      },
    }),
  })

  for (const resource of resources) {
    const id = resource.decorate().id
    const lower = id.charAt(0).toLowerCase() + id.slice(1)
    const objType = objectTypes.get(id)!
    const whereInput = whereInputs.get(id)!
    const createInput = createInputs.get(id)!
    const updateInput = updateInputs.get(id)!

    queryFields[`${lower}List`] = {
      type: new GraphQLNonNull(new GraphQLList(new GraphQLNonNull(objType))),
      args: {
        where: {
          type: whereInput,
          description: 'Typed, collision-free filter conditions.',
        },
        limit: { type: GraphQLInt },
        offset: { type: GraphQLInt },
        sortBy: { type: GraphQLString },
        sortDirection: { type: GraphQLString },
      },
      async resolve(_src, args, ctx) {
        const response = await ctx.admin.invoke(
          {
            params: { resourceId: id, action: 'list' },
            method: 'get',
            query: {
              page:
                args.offset != null && args.limit
                  ? String(Math.floor(Number(args.offset) / Number(args.limit)) + 1)
                  : '1',
              perPage: args.limit != null ? String(args.limit) : undefined,
              sortBy: args.sortBy ?? undefined,
              direction: args.sortDirection ?? undefined,
              filters: normalizeWhere(args.where),
            },
          },
          ctx.currentAdmin,
        )
        const records = (response as { records?: RecordJSON[] }).records ?? []
        return records.map(graphqlRecord)
      },
    }

    queryFields[`${lower}One`] = {
      type: objType,
      args: { id: { type: new GraphQLNonNull(GraphQLID) } },
      async resolve(_src, args, ctx) {
        // Route through `invoke('show')` so the api-key/role gates,
        // `isAccessible`, and per-property redaction all apply — never
        // reach into `findResource().findOne()` directly (IDOR). A missing
        // record surfaces as `null` (the field is nullable); access denials
        // (ForbiddenError) propagate as GraphQL errors.
        try {
          const response = await ctx.admin.invoke(
            {
              params: { resourceId: id, recordId: String(args.id), action: 'show' },
              method: 'get',
            },
            ctx.currentAdmin,
          )
          const record = (response as { record?: RecordJSON }).record
          return record ? graphqlRecord(record) : null
        } catch (err) {
          if (err instanceof RecordNotFoundError) return null
          throw err
        }
      },
    }

    queryFields[`${lower}Count`] = {
      type: new GraphQLNonNull(GraphQLInt),
      args: {
        where: {
          type: whereInput,
          description: 'Typed, collision-free filter conditions.',
        },
      },
      async resolve(_src, args, ctx) {
        // Count via `invoke('list')` (reads `meta.total`) so the same gates
        // apply as the list query; `perPage: 1` keeps the fetched page tiny
        // since only the total is needed.
        const response = await ctx.admin.invoke(
          {
            params: { resourceId: id, action: 'list' },
            method: 'get',
            query: {
              page: '1',
              perPage: '1',
              filters: normalizeWhere(args.where),
            },
          },
          ctx.currentAdmin,
        )
        return (response as { meta?: { total?: number } }).meta?.total ?? 0
      },
    }

    mutationFields[`create${idCapitalize(lower)}`] = {
      type: new GraphQLNonNull(objType),
      args: { input: { type: new GraphQLNonNull(createInput) } },
      async resolve(_src, args, ctx) {
        const response = await ctx.admin.invoke(
          {
            params: { resourceId: id, action: 'new' },
            method: 'post',
            payload: args.input as Record<string, unknown>,
          },
          ctx.currentAdmin,
        )
        return graphqlRecord((response as { record: RecordJSON }).record)
      },
    }

    mutationFields[`update${idCapitalize(lower)}`] = {
      type: new GraphQLNonNull(objType),
      args: {
        id: { type: new GraphQLNonNull(GraphQLID) },
        input: { type: new GraphQLNonNull(updateInput) },
        ...(resource.decorate().options.optimisticLock
          ? {
              expectedVersion: { type: new GraphQLNonNull(GraphQLString) },
            }
          : {}),
      },
      async resolve(_src, args, ctx) {
        try {
          const response = await ctx.admin.invoke(
            {
              params: { resourceId: id, recordId: String(args.id), action: 'edit' },
              method: 'patch',
              ...(typeof args.expectedVersion === 'string'
                ? { expectedVersion: args.expectedVersion }
                : {}),
              payload: args.input as Record<string, unknown>,
            },
            ctx.currentAdmin,
          )
          return graphqlRecord((response as { record: RecordJSON }).record)
        } catch (error) {
          if (error instanceof RecordConflictError)
            throw new GraphQLError(error.message, {
              extensions: { code: 'RECORD_CONFLICT' },
            })
          throw error
        }
      },
    }

    mutationFields[`delete${idCapitalize(lower)}`] = {
      type: new GraphQLNonNull(GraphQLBoolean),
      args: { id: { type: new GraphQLNonNull(GraphQLID) } },
      async resolve(_src, args, ctx) {
        await ctx.admin.invoke(
          {
            params: { resourceId: id, recordId: String(args.id), action: 'delete' },
            method: 'delete',
          },
          ctx.currentAdmin,
        )
        return true
      },
    }

    // Custom actions — one Mutation field that runs the action (`post`) and
    // one Query field that primes it (`get`), mirroring the REST pair. The
    // response has no declared schema (it is whatever the user's handler
    // returns), so both are typed as JSON.
    //
    // Everything goes through `admin.invoke()`, so the api-key/role gates and
    // `isAccessible` apply exactly as they do over REST. The *schema* is not
    // per-principal, though: the field exists for everyone and a denied
    // principal gets a ForbiddenError at resolve time — same as CRUD.
    for (const { fieldName, descriptor } of customActionsOf(resource, lower)) {
      const { name: actionName, actionType } = descriptor
      const args = actionArgs(actionType)

      if (mutationFields[fieldName] || queryFields[fieldName]) {
        throw new Error(
          `[modern-admin/graphql] custom action "${actionName}" on resource "${id}" ` +
            `maps to field "${fieldName}", which is already taken. Rename the action.`,
        )
      }

      if (actionName !== 'trash' || !resource.decorate().options.recycleBin)
        mutationFields[fieldName] = {
          type: GraphQLJSON,
          description: `Run the custom ${actionType} action "${actionName}" on ${id}.`,
          args,
          async resolve(_src, resolveArgs, ctx) {
            return ctx.admin.invoke(
              {
                params: actionParams(id, actionName, actionType, resolveArgs),
                method: 'post',
                payload: (resolveArgs.payload as Record<string, unknown> | undefined) ?? {},
              },
              ctx.currentAdmin,
            )
          },
        }

      queryFields[fieldName] = {
        type: GraphQLJSON,
        description:
          `Prime the custom ${actionType} action "${actionName}" on ${id} — runs its ` +
          'handler with `method: "get"` without submitting. Handlers that do not ' +
          'branch on the method will execute their full body here.',
        args,
        async resolve(_src, resolveArgs, ctx) {
          return ctx.admin.invoke(
            {
              params: actionParams(id, actionName, actionType, resolveArgs),
              method: 'get',
              query: (resolveArgs.payload as Record<string, unknown> | undefined) ?? {},
            },
            ctx.currentAdmin,
          )
        },
      }
    }

    // <resource>Events — pushes RealtimeEvent values whenever the bus
    // publishes a matching create/update/delete. The optional `kind` arg
    // narrows the stream client-side.
    subscriptionFields[`${lower}Events`] = {
      type: new GraphQLNonNull(RealtimeEventType),
      args: { kind: { type: GraphQLString } },
      async subscribe(_src, args, ctx) {
        if (!ctx.bus) {
          throw new Error(
            'GraphQL subscriptions require a realtime bus — pass `bus` to ModernAdminGraphqlModule.forRoot({ subscriptions: { bus } }).',
          )
        }
        const kindArg = args.kind as string | undefined
        const kind =
          kindArg === 'created' || kindArg === 'updated' || kindArg === 'deleted' ? kindArg : null
        const tenant = ctx.admin.tenantContext(ctx.currentAdmin)
        if (
          ctx.admin.options.tenancy &&
          (!tenant || !(await ctx.admin.canAccess(id, 'list', ctx.currentAdmin)))
        ) {
          throw new ForbiddenError()
        }
        return createRealtimeAsyncIterator(ctx.bus, {
          resourceId: id,
          kind,
          ...(tenant
            ? {
                tenantId: tenant.tenantId,
                tenantNamespace: ctx.admin.options.tenancy?.namespace ?? ctx.admin.rootPath,
                authorize: async () => {
                  const principal = ctx.refreshPrincipal
                    ? await ctx.refreshPrincipal()
                    : await ctx.admin.resolveTenantPrincipal(
                        ctx.currentAdmin,
                        tenant.tenantId,
                        true,
                      )
                  return (
                    !!principal &&
                    ctx.admin.tenantContext(principal)?.tenantId === tenant.tenantId &&
                    ctx.admin.canAccess(id, 'list', principal)
                  )
                },
              }
            : {}),
        })
      },
      resolve: (payload) => payload,
    }
  }

  // Always include a status field so the schema is non-empty even when no
  // resources are registered (helps with smoke tests / introspection).
  queryFields._status = {
    type: new GraphQLNonNull(GraphQLString),
    resolve: () => 'ok',
  }

  // Merge schema extensions (e.g. file upload mutations contributed by
  // `@modern-admin/feature-upload`). Extension factories receive the shared
  // `Upload` scalar so they don't have to redeclare it.
  const extensionContext: ExtensionContext = { Upload: GraphQLUpload }
  const extraTypes: GraphQLObjectType[] = []
  for (const factory of (admin.options.tenancy ? [] : options.extensions) ?? []) {
    const ext: GraphqlSchemaExtension =
      typeof factory === 'function' ? factory(extensionContext) : factory
    if (ext.queries) {
      for (const [name, cfg] of Object.entries(ext.queries)) {
        if (queryFields[name]) {
          throw new Error(
            `Schema extension "${ext.name ?? '(anonymous)'}" tried to redefine Query.${name}`,
          )
        }
        queryFields[name] = cfg
      }
    }
    if (ext.mutations) {
      for (const [name, cfg] of Object.entries(ext.mutations)) {
        if (mutationFields[name]) {
          throw new Error(
            `Schema extension "${ext.name ?? '(anonymous)'}" tried to redefine Mutation.${name}`,
          )
        }
        mutationFields[name] = cfg
      }
    }
    if (ext.types) {
      for (const t of ext.types) {
        // Only object types can appear in the extra-types list (input/scalar
        // types are referenced through field configs, which auto-collect them).
        if (t instanceof GraphQLObjectType) extraTypes.push(t)
      }
    }
  }

  return new GraphQLSchema({
    query: new GraphQLObjectType({ name: 'Query', fields: () => queryFields }),
    mutation:
      Object.keys(mutationFields).length > 0
        ? new GraphQLObjectType({ name: 'Mutation', fields: () => mutationFields })
        : undefined,
    subscription:
      Object.keys(subscriptionFields).length > 0
        ? new GraphQLObjectType({ name: 'Subscription', fields: () => subscriptionFields })
        : undefined,
    types: extraTypes.length > 0 ? extraTypes : undefined,
  })
}

export const createContext = (
  admin: ModernAdmin,
  currentAdmin?: CurrentAdmin,
  bus?: IRealtimeBus,
): GraphqlContext => ({
  admin,
  ...(currentAdmin ? { currentAdmin } : {}),
  loaders: new Map(),
  ...(bus ? { bus } : {}),
})
