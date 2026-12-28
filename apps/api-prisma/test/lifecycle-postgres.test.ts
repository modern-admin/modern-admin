import { describe, expect, test } from 'bun:test'
import { SQL } from 'bun'
import { PrismaResource } from '@modern-admin/adapter-prisma'
import { prisma8Client } from '@modern-admin/adapter-prisma/prisma8'
import {
  adapterContractTests,
  ModernAdmin,
  RecordConflictError,
  uuidv7,
  type RecordActionResponse,
} from '@modern-admin/core'
import { buildGraphqlSchema, createContext } from '@modern-admin/graphql'
import { defineContract, postgres18, postgresDriver } from '@prisma/orm-postgres/contract-builder'
import postgres from '@prisma/orm-postgres/runtime'
import { graphql } from 'graphql'

const url = process.env.MODERN_ADMIN_PRISMA_TEST_URL

async function fixture() {
  const schema = 'adapter_contract_' + uuidv7().replaceAll('-', '')
  const contract = defineContract(
    { requiredCapabilities: [...postgres18, ...postgresDriver], namespaces: [schema] },
    ({ field, model, type }) => ({
      models: {
        Customer: model('Customer', {
          namespace: schema,
          fields: {
            id: field.column(type.String()).id(),
            email: field.column(type.String()),
            name: field.column(type.String()),
            phone: field.column(type.String()).optional(),
            birthday: field
              .column(type.DateTime({ as: 'jsDate', storage: 'timestamp', precision: 3 }))
              .optional(),
          },
        }).sql({ table: 'customer' }),
      },
    }),
  )
  const sql = new SQL(url!)
  const db = postgres({ contract, url: url!, verifyContractSignature: false })
  const { client, dmmf } = prisma8Client(db)
  const model = dmmf.datamodel.models.find((entry) => entry.name === 'Customer')!
  const dispose = async () => {
    try {
      await db.close()
      await sql.unsafe('DROP SCHEMA IF EXISTS "' + schema + '" CASCADE')
    } finally {
      await sql.close()
    }
  }
  try {
    await sql.unsafe('CREATE SCHEMA "' + schema + '"')
    await sql.unsafe(`CREATE TABLE "${schema}".customer (
      id text PRIMARY KEY, name text NOT NULL, email text UNIQUE NOT NULL,
      phone text, birthday timestamp(3)
    )`)
  } catch (error) {
    await dispose()
    throw error
  }
  return {
    resource: new PrismaResource({ client, model }),
    labelField: 'name',
    input: (name: string) => ({ id: uuidv7(), name, email: uuidv7() + '@example.test' }),
    dispose,
    atomicUpdates: true,
    transactions: true,
  }
}

describe.skipIf(!url)('official Prisma adapter contract on PostgreSQL', () => {
  for (const check of adapterContractTests(fixture)) test(check.name, check.run)

  test('uses the database revision in conditional edits and scopes archived rows', async () => {
    const { resource, input, dispose } = await fixture()
    try {
      const admin = new ModernAdmin({
        resources: [
          {
            resource,
            // Use nullable text and datetime columns on the isolated fixture.
            options: { optimisticLock: { field: 'phone' }, recycleBin: { field: 'birthday' } },
          },
        ],
      })
      const resourceId = 'Customer'
      const id = (await resource.create(input('Initial'))).id as string
      const show = () =>
        admin.invoke<RecordActionResponse>({
          params: { resourceId, recordId: id, action: 'show' },
          method: 'get',
        })
      const version = (await show()).record.version
      expect(version).toBeDefined()
      const update = (expectedVersion: string | undefined) =>
        admin.invoke({
          params: { resourceId, recordId: id, action: 'edit' },
          method: 'patch',
          expectedVersion,
          payload: { name: 'Updated' },
        })
      const results = await Promise.allSettled([update(version), update(version)])
      expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1)
      expect(results.find((result) => result.status === 'rejected')?.reason).toBeInstanceOf(
        RecordConflictError,
      )
      await admin.invoke({
        params: { resourceId, recordId: id, action: 'delete' },
        method: 'delete',
      })
      expect(await resource.findOne(id)).toBeNull()
      const schema = buildGraphqlSchema(admin)
      const contextValue = createContext(admin)
      const trash = await graphql({ schema, source: '{ customerTrash }', contextValue })
      expect(trash.errors).toBeUndefined()
      expect(trash.data?.customerTrash).toMatchObject({ records: [{ id }] })
      const restore = await graphql({
        schema,
        source: 'mutation($id: ID!) { customerRestore(id: $id) }',
        variableValues: { id },
        contextValue,
      })
      expect(restore.errors).toBeUndefined()
      expect((await show()).record.params.name).toBe('Updated')
    } finally {
      await dispose()
    }
  })
})
