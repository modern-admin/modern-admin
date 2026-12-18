import { describe, expect, test } from 'bun:test'
import { SQL } from 'bun'
import {
  adapterContractTests,
  Filter,
  ForbiddenError,
  MemoryCacheProvider,
  ModernAdmin,
  RecordConflictError,
  RecordNotFoundError,
  uuidv7,
  type ActionContext,
  type ActionRequest,
  type ListActionResponse,
  type RecordActionResponse,
} from '@modern-admin/core'
import { drizzle } from 'drizzle-orm/bun-sql'
import { pgSchema, text, timestamp } from 'drizzle-orm/pg-core'
import { DrizzleResource } from '../src/resource.js'
import type { DrizzleClientLike } from '../src/types.js'

const url = process.env.MODERN_ADMIN_DRIZZLE_TEST_URL

async function fixture() {
  const name = 'lifecycle_test_' + uuidv7().replaceAll('-', '')
  const table = pgSchema(name).table('tasks', {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    revision: text('revision'),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  })
  const connection = new SQL(url!)
  const dispose = async () => {
    try {
      await connection.unsafe(`DROP SCHEMA IF EXISTS "${name}" CASCADE`)
    } finally {
      await connection.close()
    }
  }
  try {
    await connection.unsafe(`CREATE SCHEMA "${name}"`)
    await connection.unsafe(`CREATE TABLE "${name}".tasks (
      id text PRIMARY KEY, name text NOT NULL, revision text, deleted_at timestamptz
    )`)
  } catch (error) {
    await dispose()
    throw error
  }
  const resource = new DrizzleResource({
    client: drizzle(connection) as unknown as DrizzleClientLike,
    table,
    tableKey: 'tasks',
  })
  return {
    resource,
    labelField: 'name',
    input: (name: string) => ({ id: uuidv7(), name }),
    dispose,
    transactions: true,
    atomicUpdates: true,
  }
}

describe.skipIf(!url)('official adapter contract on PostgreSQL', () => {
  for (const check of adapterContractTests(fixture)) test(check.name, check.run)
})

describe.skipIf(!url)('record lifecycle on PostgreSQL', () => {
  test('only one writer wins and deleted rows are scoped away until restore', async () => {
    const { resource, dispose, input } = await fixture()
    try {
      const admin = new ModernAdmin({
        cache: new MemoryCacheProvider(),
        resources: [
          {
            resource,
            options: {
              optimisticLock: { field: 'revision' },
              recycleBin: { field: 'deleted_at' },
            },
          },
        ],
      })
      const resourceId = 'tasks'
      const created = (
        await admin.invoke<RecordActionResponse>({
          params: { resourceId, action: 'new' },
          method: 'post',
          payload: input('Initial'),
        })
      ).record
      expect(created.version).toBeDefined()
      expect(created.params.revision).toBeUndefined()
      const edit = (name: string) =>
        admin.invoke<RecordActionResponse>({
          params: { resourceId, recordId: created.id, action: 'edit' },
          method: 'patch',
          expectedVersion: created.version,
          payload: { name },
        })
      const results = await Promise.allSettled([edit('Alice'), edit('Bob')])
      expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1)
      expect(results.find((result) => result.status === 'rejected')?.reason).toBeInstanceOf(
        RecordConflictError,
      )
      const list = (action: 'list' | 'trash') =>
        admin.invoke<ListActionResponse>({
          params: { resourceId, action },
          method: 'get',
        })
      expect((await list('list')).meta.total).toBe(1)
      expect((await list('trash')).meta.total).toBe(0)
      await admin.invoke({
        params: { resourceId, recordId: created.id, action: 'delete' },
        method: 'delete',
      })
      expect((await list('list')).meta.total).toBe(0)
      expect(await resource.count(new Filter({}, resource))).toBe(0)
      await expect(
        admin.invoke({
          params: { resourceId, recordId: created.id, action: 'show' },
          method: 'get',
        }),
      ).rejects.toBeInstanceOf(RecordNotFoundError)
      const trash = await list('trash')
      expect(trash.records[0]?.id).toBe(created.id)
      expect(trash.records[0]?.recordActions).toContain('restore')
      const restored = await admin.invoke<RecordActionResponse>({
        params: { resourceId, recordId: created.id, action: 'restore' },
        method: 'post',
      })
      expect(restored.record.version).not.toBe(created.version)
      expect((await list('trash')).meta.total).toBe(0)
      expect((await list('list')).meta.total).toBe(1)
      await expect(edit('stale')).rejects.toBeInstanceOf(RecordConflictError)
    } finally {
      await dispose()
    }
  })

  test('supports legacy rows and checks separate recycle bin permissions', async () => {
    const { resource, dispose, input } = await fixture()
    try {
      const { id } = await resource.create(input('Legacy'))
      const recordId = String(id)
      const resourceId = 'tasks'
      const invoke = new ModernAdmin({
        resources: [
          {
            resource,
            options: {
              optimisticLock: { field: 'revision' },
              recycleBin: { field: 'deleted_at' },
              actions: {
                list: {
                  before: (request: ActionRequest, context: ActionContext) => {
                    if (request.params.action !== 'list' || context.action.name !== 'list')
                      return request
                    return { ...request, query: { ...request.query, filters: { name: 'Visible' } } }
                  },
                },
              },
            },
          },
        ],
      })
      const legacy = await invoke.invoke<RecordActionResponse>({
        params: { resourceId, recordId, action: 'show' },
        method: 'get',
      })
      expect(legacy.record.version).toBe('unversioned')
      await invoke.invoke({
        params: { resourceId, recordId, action: 'edit' },
        method: 'patch',
        expectedVersion: legacy.record.version,
        payload: { name: 'Visible' },
      })
      const hidden = await resource.create(input('Hidden'))
      await invoke.invoke({
        params: {
          resourceId,
          action: 'bulkDelete',
          recordIds: [recordId, String(hidden.id), recordId].join(','),
        },
        method: 'post',
      })
      const grants = (actions: string[]) => ({
        id: 'key-holder',
        apiKey: { id: 'key', permissions: { tasks: actions } },
      })
      const trash = { params: { resourceId, action: 'trash' }, method: 'get' } as const
      await expect(invoke.invoke(trash, grants(['list']))).rejects.toBeInstanceOf(ForbiddenError)
      const records = await invoke.invoke<ListActionResponse>(trash, grants(['list', 'trash']))
      expect(records.records.map((record) => record.id)).toEqual([recordId])
      expect(records.records[0]?.recordActions).not.toContain('restore')
      const restore = {
        params: { resourceId, recordId, action: 'restore' },
        method: 'post',
      } as const
      await expect(
        invoke.invoke(restore, grants(['list', 'trash', 'edit'])),
      ).rejects.toBeInstanceOf(ForbiddenError)
      await invoke.invoke(restore, grants(['list', 'trash', 'edit', 'restore']))
      expect(await resource.count(new Filter({}, resource))).toBe(1)
    } finally {
      await dispose()
    }
  })
})
