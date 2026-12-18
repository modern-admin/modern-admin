import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { SQL } from 'bun'
import {
  Filter,
  ForbiddenError,
  RecordNotFoundError,
  ValidationError,
  uuidv7,
} from '@modern-admin/core'
import { drizzle } from 'drizzle-orm/bun-sql'
import { integer, pgSchema, text, timestamp } from 'drizzle-orm/pg-core'
import { DrizzleResource } from '../src/resource.js'
import type { DrizzleClientLike } from '../src/types.js'

const url = process.env.MODERN_ADMIN_DRIZZLE_TEST_URL

describe.skipIf(!url)('Drizzle resources on PostgreSQL', () => {
  const name = 'resource_test_' + uuidv7().replaceAll('-', '')
  const orders = pgSchema(name).table('orders', {
    id: text('id').primaryKey(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
    status: text('order_status').notNull(),
    amount: integer('total_amount').notNull(),
    organizationId: text('organization_id').notNull().default('default'),
  })
  let connection: SQL
  let resource: DrizzleResource

  beforeAll(async () => {
    connection = new SQL(url!)
    await connection.unsafe(`CREATE SCHEMA "${name}"`)
    await connection.unsafe(`CREATE TABLE "${name}".orders (
      id text PRIMARY KEY, created_at timestamptz NOT NULL,
      order_status text NOT NULL, total_amount integer NOT NULL,
      organization_id text NOT NULL DEFAULT 'default'
    )`)
    resource = new DrizzleResource({
      client: drizzle(connection) as unknown as DrizzleClientLike,
      table: orders,
      tableKey: 'orders',
    })
  })

  afterAll(async () => {
    if (!connection) return
    try {
      await connection.unsafe(`DROP SCHEMA IF EXISTS "${name}" CASCADE`)
    } finally {
      await connection.close()
    }
  })

  test('uses physical columns for writes, filters and analytics and rolls back a transaction', async () => {
    const id = uuidv7()
    const created = new Date('2026-01-02T03:04:05Z')
    const query = new Filter({ order_status: { operator: 'eq', value: 'paid' } }, resource)
    await resource.create({ id, created_at: created, order_status: 'paid', total_amount: 12 })
    expect((await resource.find(query, { limit: 5, offset: 0 }))[0]?.get('total_amount')).toBe(12)
    await expect(
      resource.transaction(async () => {
        await resource.update(id, { total_amount: 800 })
        expect((await resource.findOne(id))?.get('total_amount')).toBe(800)
        throw new Error('rollback')
      }),
    ).rejects.toThrow('rollback')
    expect((await resource.findOne(id))?.get('total_amount')).toBe(12)
    const result = await resource.aggregateTimeSeries(query, {
      step: 'day',
      metric: 'sum',
      field: 'total_amount',
      dateField: 'created_at',
      from: new Date('2026-01-02'),
      to: new Date('2026-01-03'),
    })
    expect(result.series[0]?.points).toEqual([{ date: '2026-01-02', value: 12 }])
    await resource.delete(id)
    expect(await resource.count(query)).toBe(0)
  })

  test('checks the stored values atomically, using the physical column names', async () => {
    const id = uuidv7()
    await resource.create({ id, created_at: new Date(), order_status: 'open', total_amount: 10 })
    await resource.update(id, { total_amount: 20 })
    expect(await resource.updateIf(id, { total_amount: 30 }, { total_amount: 10 })).toBeNull()
    expect((await resource.findOne(id))?.get('total_amount')).toBe(20)
    expect(await resource.updateIf(id, { total_amount: 30 }, { total_amount: 20 })).toMatchObject({
      total_amount: 30,
    })
    await resource.delete(id)
  })

  test('binds both reads and writes to the organization on the same adapter instance', async () => {
    resource.configureTenancy({ mode: 'tenant', field: 'organization_id' })
    const alpha = resource.forTenant({ tenantId: 'alpha', role: 'editor', accessVersion: '1' })
    const beta = resource.forTenant({ tenantId: 'beta', role: 'editor', accessVersion: '1' })
    const aId = uuidv7()
    const bId = uuidv7()
    const created_at = new Date('2026-01-02T03:04:05Z')
    await Promise.all([
      alpha.create({ id: aId, created_at, order_status: 'Paid A', total_amount: 10 }),
      beta.create({ id: bId, created_at, order_status: 'Paid B', total_amount: 20 }),
    ])
    const filter = new Filter({}, resource)
    await expect(resource.find(filter, { limit: 1, offset: 0 })).rejects.toBeInstanceOf(
      ForbiddenError,
    )
    expect(await alpha.count(filter)).toBe(1)
    expect(await alpha.distinct('order_status')).toEqual(['Paid A'])
    expect((await alpha.search('paid', ['order_status'])).map((r) => r.id())).toEqual([aId])
    expect((await alpha.findMany([aId, bId])).map((r) => r.id())).toEqual([aId])
    await expect(alpha.update(bId, { total_amount: 50 })).rejects.toBeInstanceOf(
      RecordNotFoundError,
    )
    await expect(alpha.update(aId, { organization_id: 'beta' })).rejects.toBeInstanceOf(
      ValidationError,
    )
    await expect(alpha.delete(bId)).rejects.toBeInstanceOf(RecordNotFoundError)
    const trends = await alpha.aggregateTimeSeries(filter, {
      dateField: 'created_at',
      field: 'total_amount',
      metric: 'sum',
      step: 'day',
      from: new Date('2026-01-02'),
      to: new Date('2026-01-03'),
    })
    expect(trends.series[0]?.points).toEqual([{ date: '2026-01-02', value: 10 }])
    expect(await alpha.deleteMany(filter)).toBe(1)
    expect(await beta.count(filter)).toBe(1)
  })
})
