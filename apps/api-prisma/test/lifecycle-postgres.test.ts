import { describe, expect, test } from 'bun:test'
import { SQL } from 'bun'
import { PrismaResource, type DmmfModel } from '@modern-admin/adapter-prisma'
import {
  adapterContractTests,
  ModernAdmin,
  RecordConflictError,
  uuidv7,
  type RecordActionResponse,
} from '@modern-admin/core'
import { buildGraphqlSchema, createContext } from '@modern-admin/graphql'
import { PrismaPg } from '@prisma/adapter-pg'
import internals from '@prisma/internals'
import { graphql } from 'graphql'
import { PrismaClient } from '../src/generated/prisma/client'

const url = process.env.MODERN_ADMIN_PRISMA_TEST_URL

async function fixture() {
  const datamodel = await Bun.file(new URL('../prisma/schema.prisma', import.meta.url)).text()
  const dmmf = await internals.getDMMF({ datamodel })
  const model = dmmf.datamodel.models.find((entry) => entry.name === 'Customer')! as DmmfModel
  const schema = 'adapter_contract_' + uuidv7().replaceAll('-', '')
  const sql = new SQL(url!)
  const client = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }, { schema }) })
  const dispose = async () => {
    try {
      await client.$disconnect()
      await sql.unsafe('DROP SCHEMA IF EXISTS "' + schema + '" CASCADE')
    } finally {
      await sql.close()
    }
  }
  try {
    await sql.unsafe('CREATE SCHEMA "' + schema + '"')
    const namespace = '"' + schema + '"'
    await sql.unsafe(
      `CREATE TYPE ${namespace}."CustomerTier" AS ENUM ('free', 'pro', 'enterprise')`,
    )
    await sql.unsafe(`CREATE TABLE ${namespace}.customer (LIKE public.customer INCLUDING ALL)`)
    await sql.unsafe(`ALTER TABLE ${namespace}.customer ALTER COLUMN tier DROP DEFAULT`)
    await sql.unsafe(
      `ALTER TABLE ${namespace}.customer ALTER COLUMN tier TYPE ${namespace}."CustomerTier" USING tier::text::${namespace}."CustomerTier"`,
    )
    await sql.unsafe(`ALTER TABLE ${namespace}.customer ALTER COLUMN tier SET DEFAULT 'free'`)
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
