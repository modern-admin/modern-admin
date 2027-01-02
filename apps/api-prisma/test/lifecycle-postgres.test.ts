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
  type RollupEntry,
} from '@modern-admin/core'
import { buildGraphqlSchema, createContext } from '@modern-admin/graphql'
import { PrismaAnalyticsRollupStore, PrismaConfigStore } from '@modern-admin/system-prisma'
import { defineContract, postgres18, postgresDriver } from '@prisma/orm-postgres/contract-builder'
import postgres from '@prisma/orm-postgres/runtime'
import { contractFromJson } from '@prisma/orm-postgres/static'
import { graphql } from 'graphql'
import contractJson from '../src/generated/prisma8/contract.json' with { type: 'json' }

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
            id: field.column(type.Uuid()).id(),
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
  const { client, dmmf, readOnlyQuery } = prisma8Client(db)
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
      id uuid PRIMARY KEY, name text NOT NULL, email text UNIQUE NOT NULL,
      phone text, birthday timestamp(3)
    )`)
  } catch (error) {
    await dispose()
    throw error
  }
  return {
    client,
    readOnlyQuery,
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

  test('preserves a trailing SQL line comment in a read-only query', async () => {
    const { readOnlyQuery, dispose } = await fixture()
    try {
      expect(await readOnlyQuery('SELECT 1 AS n -- note')).toEqual([{ n: 1 }])
    } finally {
      await dispose()
    }
  })

  test('exposes enum and list metadata and filters stored values from the emitted contract', async () => {
    const db = postgres({ contract: contractFromJson(contractJson), url: url! })
    try {
      const { client, dmmf } = prisma8Client(db)
      const { models, enums } = dmmf.datamodel
      const resource = (name: string) =>
        new PrismaResource({ client, model: models.find((model) => model.name === name)!, enums })
      const customers = resource('Customer')
      const products = resource('Product')
      expect(customers.property('tier')?.availableValues()).toEqual(['free', 'pro', 'enterprise'])
      expect(products.property('gallery')?.isArray()).toBe(true)

      await client.$transaction(async (tx) => {
        const id = uuidv7()
        await tx.customer.create({
          data: { id, email: id + '@example.test', name: 'Test', tier: 'pro' },
        })
        expect(await tx.customer.findFirst({ where: { id, tier: 'pro' } })).toMatchObject({
          tier: 'pro',
        })
        expect(await tx.customer.count({ where: { id, tier: 'free' } })).toBe(0)

        const where = { id: uuidv7() }
        const gallery = ['first', 'second']
        await tx.product.create({ data: { ...where, name: 'Test', gallery } })
        expect(await tx.product.findUnique({ where })).toMatchObject({ gallery })
        const count = (filter: object) => tx.product.count({ where: { ...where, gallery: filter } })
        expect(await count({ has: 'first' })).toBe(1)
        expect(await count({ hasSome: ['second', 'absent'] })).toBe(1)
        expect(await count({ hasEvery: ['second', 'absent'] })).toBe(0)
        expect(await count({ isEmpty: true })).toBe(0)
        await tx.product.update({ where, data: { gallery: [] } })
        expect(await count({ isEmpty: true })).toBe(1)
        await tx.product.delete({ where })
        await tx.customer.delete({ where: { id } })
      })
    } finally {
      await db.close()
    }
  })

  test('supports text operations on native PostgreSQL UUID columns', async () => {
    const { client, resource, input, dispose } = await fixture()
    try {
      const data = input('UUID filter')
      const { id } = data
      await resource.create(data)
      expect((await resource.search(id.slice(-8), ['id'])).map((row) => row.id())).toEqual([id])

      const filter = { mode: 'insensitive' }
      for (const predicate of [
        { startsWith: id.slice(0, 8) },
        { endsWith: id.slice(-8) },
        { equals: id.toUpperCase() },
        { in: [id.toUpperCase()] },
      ]) {
        expect(await client.customer.count({ where: { id: { ...filter, ...predicate } } })).toBe(1)
      }
    } finally {
      await dispose()
    }
  })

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

  test('preserves config and rollup write fencing through Prisma 8', async () => {
    const db = postgres({ contract: contractFromJson(contractJson), url: url! })
    const { client } = prisma8Client(db)
    const config = new PrismaConfigStore(client.maConfig)
    const rollups = new PrismaAnalyticsRollupStore(client)
    const resource = `adapter_contract_${uuidv7()}`
    try {
      const initial = { revision: 1 }
      const create = () =>
        config.compareAndSet('resource', resource, 'dashboard', undefined, initial)
      expect((await Promise.all([create(), create()])).sort()).toEqual([false, true])
      const write = (revision: number) =>
        config.compareAndSet('resource', resource, 'dashboard', initial, { revision })
      const writes = await Promise.all([write(2), write(3)])
      expect(writes.filter(Boolean)).toHaveLength(1)
      expect(await config.get('resource', resource, 'dashboard')).toEqual({
        revision: writes[0] ? 2 : 3,
      })

      const rollback = new Error('test rollback')
      const transaction = client.$transaction(async (tx) => {
        const store = new PrismaConfigStore(tx.maConfig)
        await store.compareAndSet('resource', resource, 'rollback', undefined, initial)
        throw rollback
      })
      await expect(transaction).rejects.toBe(rollback)
      expect(await config.get('resource', resource, 'rollback')).toBeUndefined()

      const key = {
        resource,
        definitionHash: 'definition',
        scopeHash: 'scope',
        grain: 'hour' as const,
      }
      const range = {
        from: new Date('2026-01-01T00:00:00Z'),
        until: new Date('2026-01-01T01:00:00Z'),
      }
      const entry: RollupEntry = {
        ...key,
        id: uuidv7(),
        dateField: 'date',
        bucketStart: range.from,
        computedAt: range.until,
        groups: [],
      }
      const version = await rollups.version(resource)
      expect(
        await Promise.all([
          rollups.publish(resource, version, [entry]),
          rollups.publish(resource, version, [{ ...entry, id: uuidv7() }]),
        ]),
      ).toEqual([true, true])
      expect(await rollups.read(key, range)).toHaveLength(1)
      await rollups.invalidate(resource)
      expect(await rollups.publish(resource, version, [entry])).toBe(false)
      expect(await rollups.read(key, range)).toEqual([])
    } finally {
      try {
        await client.maConfig.deleteMany({ where: { scope: 'resource', scopeId: resource } })
        await client.maAnalyticsRollup.deleteMany({ where: { resource } })
        await client.maAnalyticsState.deleteMany({ where: { resource } })
      } finally {
        await db.close()
      }
    }
  })
})
