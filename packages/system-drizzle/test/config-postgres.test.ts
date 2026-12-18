import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { SQL } from 'bun'
import { uuidv7 } from '@modern-admin/core'
import { drizzle } from 'drizzle-orm/bun-sql'
import { DrizzleConfigStore, type DrizzleLike } from '../src'
import { maConfig } from '../src/schema/pg.js'

const url = process.env.MODERN_ADMIN_DRIZZLE_TEST_URL

describe.skipIf(!url)('Drizzle config store on PostgreSQL', () => {
  const schema = 'config_test_' + uuidv7().replaceAll('-', '')
  let connections: SQL[]
  let stores: DrizzleConfigStore[]

  beforeAll(async () => {
    connections = [new SQL(url!, { max: 1 }), new SQL(url!, { max: 1 })]
    await connections[0]!.unsafe(`CREATE SCHEMA "${schema}"`)
    for (const connection of connections) await connection.unsafe(`SET search_path TO "${schema}"`)
    await connections[0]!`
      CREATE TABLE ma_config (
        id uuid PRIMARY KEY,
        scope text NOT NULL,
        scope_id text,
        key text NOT NULL,
        value jsonb,
        updated_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE NULLS NOT DISTINCT (scope, scope_id, key)
      )
    `
    stores = connections.map(
      (connection) =>
        new DrizzleConfigStore(drizzle(connection) as unknown as DrizzleLike, maConfig),
    )
  })

  afterAll(async () => {
    if (!connections) return
    try {
      await connections[0]!.unsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`)
    } finally {
      await Promise.all(connections.map((connection) => connection.close()))
    }
  })

  test('two connections cannot both create or replace the same revision', async () => {
    const key = 'dashboard:v1'
    const initial = { charts: [] }
    const created = await Promise.all(
      stores.map((store) => store.compareAndSet('global', null, key, undefined, initial)),
    )
    expect(created.sort()).toEqual([false, true])
    const candidates = [{ charts: ['first'] }, { charts: ['second'] }]
    const updated = await Promise.all(
      stores.map((store, index) =>
        store.compareAndSet('global', null, key, initial, candidates[index]),
      ),
    )
    expect(updated.filter(Boolean)).toHaveLength(1)
    expect(await stores[0]!.get('global', null, key)).toEqual(candidates[updated.indexOf(true)])
    expect(await stores[1]!.list('global', null)).toHaveLength(1)
  })
})
