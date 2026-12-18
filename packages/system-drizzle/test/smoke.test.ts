// Smoke tests for `@modern-admin/system-drizzle`.
//
// Drizzle's typed `db` is hard to mock end-to-end without standing up a
// real (or pglite) Postgres instance — and we deliberately avoid pulling
// either into the unit suite. These tests only verify:
//   - `setupDrizzleSystem` constructs all six stores
//   - each store carries the table reference it was wired with
//   - basic happy-path inserts forward the expected payload
//
// Behavioural parity with the Prisma adapter (filters, upsert semantics,
// expiry, tag invalidation, …) is covered by the integration test
// suite in `apps/api-prisma`/`apps/api-drizzle` once those exist, and by
// the Prisma-side tests in `packages/system-prisma/test/stores.test.ts`
// which exercise the same logic on the same Zod entry shapes.

import { describe, expect, it } from 'bun:test'
import { getTableConfig } from 'drizzle-orm/pg-core'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { setupDrizzleSystem } from '../src/index.js'
import { systemTables, tenantSystemTables } from '../src/schema/pg.js'

interface Call {
  method: string
  args: unknown[]
}

function fakeDb(): { calls: Call[]; db: any } {
  const calls: Call[] = []
  // Each builder method returns `this` and resolves to `[]` when awaited,
  // so chains like .insert(t).values(v).returning() complete without
  // actually executing SQL. Real behaviour is covered elsewhere; here we
  // only assert the shape of the call.
  const chain: any = new Proxy(function () {}, {
    get(_, prop) {
      // any prop access returns the same chain proxy so .where().orderBy()
      // .limit().offset() all keep going.
      if (prop === 'then') {
        // make awaiting the chain resolve to []
        return (resolve: (v: unknown) => unknown) => resolve([])
      }
      return (...args: unknown[]) => {
        calls.push({ method: String(prop), args })
        return chain
      }
    },
    apply() {
      return chain
    },
  })
  const db: any = {
    insert: (t: unknown) => {
      calls.push({ method: 'insert', args: [t] })
      return chain
    },
    select: (f?: unknown) => {
      calls.push({ method: 'select', args: f === undefined ? [] : [f] })
      return chain
    },
    update: (t: unknown) => {
      calls.push({ method: 'update', args: [t] })
      return chain
    },
    delete: (t: unknown) => {
      calls.push({ method: 'delete', args: [t] })
      return chain
    },
  }
  return { calls, db }
}

describe('setupDrizzleSystem', () => {
  it('constructs all six stores', () => {
    const { db } = fakeDb()
    const sys = setupDrizzleSystem(db, systemTables)
    expect(sys.logStore).toBeDefined()
    expect(sys.webhookStore).toBeDefined()
    expect(sys.configStore).toBeDefined()
    expect(sys.historyStore).toBeDefined()
    expect(sys.aiTaskStore).toBeDefined()
    expect(sys.cacheStore).toBeDefined()
  })

  it('exposes every store as part of ISystemStores', () => {
    const { db } = fakeDb()
    const sys = setupDrizzleSystem(db, systemTables)
    // Compile-time check via runtime keys.
    const keys: (keyof typeof sys)[] = [
      'logStore',
      'webhookStore',
      'configStore',
      'historyStore',
      'aiTaskStore',
      'cacheStore',
    ]
    for (const k of keys) expect(sys[k]).toBeTruthy()
  })
})

describe('DrizzleLogStore.record', () => {
  it('forwards the entry to db.insert(maLog).values(...)', async () => {
    const { calls, db } = fakeDb()
    const { logStore } = setupDrizzleSystem(db, systemTables)
    await logStore.record({
      resourceId: 'users',
      action: 'new',
      recordId: '1',
      at: 1234567890,
    })
    const insert = calls.find((c) => c.method === 'insert')
    const values = calls.find((c) => c.method === 'values')
    expect(insert).toBeTruthy()
    expect(insert!.args[0]).toBe(systemTables.maLog)
    expect(values?.args[0]).toMatchObject({
      resourceId: 'users',
      action: 'new',
      recordId: '1',
      at: 1234567890,
    })
  })
})

describe('Drizzle retention stores', () => {
  it('issues bounded deletes for action-log age retention', async () => {
    const { calls, db } = fakeDb()
    const { logStore } = setupDrizzleSystem(db, systemTables)

    expect(await logStore.prune({ keepDays: 30 })).toBe(0)
    expect(calls.some((call) => call.method === 'delete')).toBe(true)
    expect(calls.some((call) => call.method === 'returning')).toBe(true)
  })

  it('groups history by record for keepLast retention', async () => {
    const { calls, db } = fakeDb()
    const { historyStore } = setupDrizzleSystem(db, systemTables)

    expect(await historyStore.prune({ keepLast: 10 })).toBe(0)
    expect(calls.some((call) => call.method === 'groupBy')).toBe(true)
  })
})

describe('DrizzleConfigStore.set', () => {
  it('uses a conditional update or insert, reporting no matched rows as a conflict', async () => {
    const { calls, db } = fakeDb()
    const { configStore } = setupDrizzleSystem(db, systemTables)
    const replace = (expected: unknown) =>
      configStore.compareAndSet!('global', null, 'dashboard:v1', expected, { charts: [] })
    expect(await replace(undefined)).toBeFalse()
    expect(await replace({ charts: ['a'] })).toBeFalse()
    expect(calls.map((c) => c.method)).toEqual([
      'insert',
      'values',
      'onConflictDoNothing',
      'returning',
      'update',
      'set',
      'where',
      'returning',
    ])
  })

  it('uses insert + onConflictDoUpdate for upsert semantics', async () => {
    const { calls, db } = fakeDb()
    const { configStore } = setupDrizzleSystem(db, systemTables)
    await configStore.set('global', null, 'theme', 'dark')
    expect(calls.some((c) => c.method === 'insert')).toBe(true)
    expect(calls.some((c) => c.method === 'onConflictDoUpdate')).toBe(true)
  })
})

describe('DrizzleCacheStore.set', () => {
  it('uses insert + onConflictDoUpdate', async () => {
    const { calls, db } = fakeDb()
    const { cacheStore } = setupDrizzleSystem(db, systemTables)
    await cacheStore.set('k', 1, { ttlMs: 1000, tags: ['t'] })
    expect(calls.some((c) => c.method === 'insert')).toBe(true)
    expect(calls.some((c) => c.method === 'onConflictDoUpdate')).toBe(true)
  })
})

describe('schema/pg', () => {
  it('exports all expected system tables', () => {
    expect(systemTables.maLog).toBeDefined()
    expect(systemTables.maWebhook).toBeDefined()
    expect(systemTables.maWebhookDelivery).toBeDefined()
    expect(systemTables.maConfig).toBeDefined()
    expect(systemTables.maHistory).toBeDefined()
    expect(systemTables.maAiTask).toBeDefined()
    expect(systemTables.maAiTaskEvent).toBeDefined()
    expect(systemTables.maCache).toBeDefined()
  })

  it('maAccount matches the Better Auth 1.7 identity contract', () => {
    const config = getTableConfig(systemTables.maAccount)
    const issuer = config.columns.find((column) => column.name === 'issuer')
    expect(issuer?.notNull).toBe(true)
    expect(config.uniqueConstraints).toContainEqual(
      expect.objectContaining({
        name: 'ma_account_issuer_account_id_uq',
        columns: expect.arrayContaining([
          expect.objectContaining({ name: 'issuer' }),
          expect.objectContaining({ name: 'account_id' }),
        ]),
      }),
    )
    expect(config.indexes).toContainEqual(
      expect.objectContaining({
        config: expect.objectContaining({ name: 'ma_account_user_id_idx' }),
      }),
    )
  })

  it.each([
    ['maSession', systemTables.maSession, ['user_id']],
    ['maVerification', systemTables.maVerification, ['identifier']],
    ['maApiKey', systemTables.maApiKey, ['config_id', 'reference_id', 'key']],
  ] as const)('%s indexes the Better Auth lookup fields', (_name, table, fields) => {
    const config = getTableConfig(table)
    for (const name of fields) {
      expect(config.indexes).toContainEqual(
        expect.objectContaining({
          config: expect.objectContaining({
            columns: [expect.objectContaining({ name })],
          }),
        }),
      )
    }
  })

  it('ships a fail-closed transactional Better Auth 1.7 migration', async () => {
    const migration = await readFile(
      join(import.meta.dir, '../migrations/postgres/better-auth-1.7-account-identities.sql'),
      'utf8',
    )
    const addNullable = migration.indexOf('ADD COLUMN issuer TEXT;')
    const backfill = migration.indexOf('UPDATE ma_account')
    const setNotNull = migration.indexOf('ALTER COLUMN issuer SET NOT NULL')
    expect(addNullable).toBeGreaterThan(-1)
    expect(backfill).toBeGreaterThan(addNullable)
    expect(setNotNull).toBeGreaterThan(backfill)
    expect(migration).toContain("WHEN 'credential' THEN 'local:credential'")
    expect(migration).toContain("WHEN 'google' THEN 'https://accounts.google.com'")
    expect(migration).toContain('unknown account providers')
    expect(migration).toContain('duplicate (issuer, accountId) identities')
    expect(migration).toContain('BEGIN;')
    expect(migration).toContain('COMMIT;')
  })
})

describe('opt-in organization schema', () => {
  it('keeps the original tables and queries free of organization columns', async () => {
    const { db, calls } = fakeDb()
    const { webhookStore, logStore } = setupDrizzleSystem(db, systemTables)
    expect(systemTables.maLog).not.toHaveProperty('tenantId')
    expect(systemTables.maWebhook).not.toHaveProperty('tenantId')
    await webhookStore.listDeliveries('first')
    expect(calls.filter((call) => call.method === 'select')).toHaveLength(1)
    expect(() => webhookStore.forTenant('alpha')).toThrow('tenantId')
    await expect(logStore.list({ tenantId: 'alpha' })).rejects.toThrow('tenantId')
  })
  it('adds columns and indexes only in the tenant schema', async () => {
    const { db, calls } = fakeDb()
    const tables = tenantSystemTables()
    expect(tables.maLog.tenantId.name).toBe('tenant_id')
    expect(tables.maWebhook.tenantId.name).toBe('tenant_id')
    const { webhookStore, logStore } = setupDrizzleSystem(db, tables)
    await logStore.record({ tenantId: 'alpha', resourceId: 'r', action: 'new', at: 10 })
    expect(calls.find((call) => call.method === 'values')?.args[0]).toMatchObject({
      tenantId: 'alpha',
    })
    await webhookStore.forTenant('alpha').list()
    expect(calls.find((call) => call.method === 'where')?.args[0]).toBeDefined()
  })
})
