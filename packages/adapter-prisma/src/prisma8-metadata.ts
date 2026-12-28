import type { DmmfDatamodel, DmmfField, DmmfModel } from './types.js'

interface ContractColumn {
  codecId: string
  dataType: string
  nullable: boolean
  many?: object
  default?: unknown
  typeParams?: { typeName?: string; precision?: number }
}

interface ContractModel {
  storage?: { table: string; namespaceId: string; fields: Record<string, { column: string }> }
  relations?: Record<
    string,
    {
      cardinality: string
      nullable?: boolean
      on: { localFields: string[]; targetFields: string[] }
      to: { model: string; namespace?: string }
    }
  >
}

interface ContractTable {
  columns: Record<string, ContractColumn>
  primaryKey?: { columns: string[] }
  indexes?: { columns?: string[]; unique?: boolean }[]
  uniques?: { columns: string[] }[]
  foreignKeys?: { source: { columns: string[] }; target: { tableName: string } }[]
}

interface PostgresContract {
  domain: { namespaces: Record<string, { models: Record<string, ContractModel> }> }
  storage: {
    namespaces: Record<
      string,
      {
        entries: {
          table?: Record<string, ContractTable>
          native_enum?: Record<string, { members: string[] }>
        }
      }
    >
  }
  execution?: {
    mutations?: {
      defaults?: {
        ref: { namespace: string; entry: string; field: string }
        onCreate?: { id?: string }
      }[]
    }
  }
}

const scalars: Record<string, string> = {
  int2: 'Int',
  int4: 'Int',
  int8: 'BigInt',
  int8number: 'Int',
  float4: 'Float',
  float8: 'Float',
  numeric: 'Decimal',
  bool: 'Boolean',
  json: 'Json',
  jsonb: 'Json',
  bytea: 'Bytes',
  timestamp: 'DateTime',
  timestamptz: 'DateTime',
  date: 'DateTime',
  time: 'DateTime',
  timetz: 'DateTime',
}

export interface Prisma8Model {
  namespace: string
  model: DmmfModel
  columns: ReadonlyMap<string, ContractColumn>
  relations: ReadonlyMap<string, { model: string; namespace: string }>
  uuidDefaults: readonly string[]
}

export function prisma8Metadata(contract: object): {
  datamodel: DmmfDatamodel
  models: Map<string, Prisma8Model>
} {
  const { domain, storage, execution } = contract as PostgresContract
  const models = new Map<string, Prisma8Model>()
  const enums = new Map<string, { name: string; values: { name: string }[] }>()
  for (const [namespace, definition] of Object.entries(domain.namespaces)) {
    for (const [name, model] of Object.entries(definition.models)) {
      const location = model.storage
      if (!location) continue
      const entries = storage.namespaces[location.namespaceId]?.entries
      const table = entries?.table?.[location.table]
      if (!table) continue

      const columns = new Map<string, ContractColumn>()
      const fieldNames = new Map(
        Object.entries(location.fields).map(([field, { column }]) => [column, field]),
      )
      const logicalFields = (keys: string[]) => keys.map((key) => fieldNames.get(key) ?? key)
      const primary = logicalFields(table.primaryKey?.columns ?? [])
      const uniques = [
        ...(table.uniques ?? []).map(({ columns }) => columns),
        ...(table.indexes ?? []).flatMap(({ columns, unique }) =>
          unique && columns ? [columns] : [],
        ),
      ].map(logicalFields)
      const defaults = (execution?.mutations?.defaults ?? []).filter(
        ({ ref }) => ref.namespace === location.namespaceId && ref.entry === location.table,
      )
      const fields: DmmfField[] = []
      for (const [columnName, field] of fieldNames) {
        const column = table.columns[columnName]
        if (!column) continue
        columns.set(field, column)
        const pgType = column.dataType.replace(/^pg\//, '')
        const enumName = column.typeParams?.typeName
        const members = enumName && entries?.native_enum?.[enumName]?.members
        if (enumName && members) {
          enums.set(enumName, { name: enumName, values: members.map((name) => ({ name })) })
        }
        fields.push({
          name: field,
          dbName: columnName,
          kind: members ? 'enum' : 'scalar',
          type: (members && enumName) || scalars[pgType] || 'String',
          ...(pgType === 'timestamptz'
            ? { nativeType: ['Timestamptz', [String(column.typeParams?.precision ?? 6)]] }
            : {}),
          isList: Boolean(column.many),
          isRequired: !column.nullable || Boolean(column.many),
          isId: primary.length === 1 && primary[0] === field,
          isUnique: uniques.some((keys) => keys.length === 1 && keys[0] === field),
          isReadOnly: false,
          hasDefaultValue:
            column.default !== undefined ||
            defaults.some(({ ref, onCreate }) => !!onCreate && ref.field === columnName),
        })
      }
      const relations = new Map<string, { model: string; namespace: string }>()
      for (const [field, { cardinality, nullable, on, to }] of Object.entries(
        model.relations ?? {},
      )) {
        const targetNamespace = to.namespace ?? namespace
        relations.set(field, { model: to.model, namespace: targetNamespace })
        const targetTable = domain.namespaces[targetNamespace]?.models[to.model]?.storage?.table
        const localColumns = on.localFields.map((key) => location.fields[key]?.column)
        const ownsKey = table.foreignKeys?.some(
          ({ source, target }) =>
            target.tableName === targetTable &&
            source.columns.length === localColumns.length &&
            source.columns.every((key, index) => key === localColumns[index]),
        )
        fields.push({
          name: field,
          kind: 'object',
          type: to.model,
          isList: cardinality === '1:N' || cardinality === 'N:M',
          isRequired: !nullable,
          isId: false,
          isUnique: false,
          isReadOnly: true,
          hasDefaultValue: false,
          ...(ownsKey
            ? { relationFromFields: on.localFields, relationToFields: on.targetFields }
            : {}),
        })
      }

      models.set(`${namespace}.${name}`, {
        namespace,
        model: {
          name,
          dbName: location.table,
          schema: location.namespaceId,
          fields,
          primaryKey: primary.length ? { name: null, fields: primary } : null,
          uniqueFields: uniques,
        },
        columns,
        relations,
        uuidDefaults: defaults
          .filter(({ onCreate }) => onCreate?.id === 'uuidv7')
          .map(({ ref }) => fieldNames.get(ref.field) ?? ref.field),
      })
    }
  }
  return {
    datamodel: {
      models: Array.from(models.values(), ({ model }) => model),
      enums: [...enums.values()],
    },
    models,
  }
}
