import { expect, test } from 'bun:test'
import { MemoryConfigStore, ModernAdmin, tenantHeader } from '@modern-admin/core'
import { AuthController } from '../src/auth.controller.js'
import { tenantConfigStore } from '../src/tenant-config.js'
import { resolveTransferIdentity } from '../src/transfer-access.js'

const currentAdmin = { id: 'user' }
const membership = { tenantId: 'alpha', role: 'reader', accessVersion: '1' }

test('an ordinary session keeps its response shape and ignores organization headers', async () => {
  const auth = new AuthController(new ModernAdmin())
  expect(await auth.me({ currentAdmin, headers: { [tenantHeader]: 'alpha' } })).toEqual({
    user: currentAdmin,
  })
})

test('a host can resolve its single organization without a membership picker', async () => {
  const admin = new ModernAdmin({ tenancy: { resolve: async () => membership } })
  const auth = new AuthController(admin)
  expect(await auth.me({ currentAdmin })).toMatchObject({
    organizationId: 'alpha',
    user: { role: 'reader' },
  })
  const invalid = await auth.me({ currentAdmin, headers: { [tenantHeader]: ['alpha', 'beta'] } })
  expect(invalid.organizationId).toBeUndefined()
})

test('an explicit-only resolver cannot silently select a tenant for one of two parallel requests', async () => {
  const organizations = [{ id: 'alpha', name: 'Alpha' }]
  const admin = new ModernAdmin({
    tenancy: {
      list: async () => organizations,
      resolve: async (_, id) => (id === 'alpha' ? membership : null),
    },
  })
  const auth = new AuthController(admin)
  expect(await auth.me({ currentAdmin })).toEqual({ user: currentAdmin, organizations })
  expect(
    (await auth.me({ currentAdmin, headers: { [tenantHeader]: 'alpha' } })).organizationId,
  ).toBe('alpha')
})

test('workers refuse mismatched jobs in both deployment modes before loading users', async () => {
  const tenant = new ModernAdmin({ tenancy: { resolve: async () => membership } })
  const ordinary = new ModernAdmin()
  const resolve = async () => {
    throw new Error('unexpected identity lookup')
  }
  expect(await resolveTransferIdentity(tenant, resolve, 'user')).toBeNull()
  expect(await resolveTransferIdentity(ordinary, resolve, 'user', 'alpha')).toBeNull()
})

test('atomic read markers stay independent for the same account in two organizations', async () => {
  const store = new MemoryConfigStore()
  expect(tenantConfigStore(store, new ModernAdmin(), currentAdmin)).toBe(store)
  const admin = new ModernAdmin({
    tenancy: { resolve: async (_, id) => (id ? { ...membership, tenantId: id } : null) },
  })
  const scoped = async (id: string) =>
    tenantConfigStore(store, admin, await admin.resolveTenantPrincipal(currentAdmin, id))
  const alpha = await scoped('alpha')
  const beta = await scoped('beta')
  const key = 'activity-read:v1'
  expect(await alpha.compareAndSet!('user', currentAdmin.id, key, undefined, [1])).toBe(true)
  expect(await beta.get('user', currentAdmin.id, key)).toBeUndefined()
  expect(await beta.compareAndSet!('user', currentAdmin.id, key, undefined, [2])).toBe(true)
  expect(await (await scoped('alpha')).get('user', currentAdmin.id, key)).toEqual([1])
  expect(await store.list('user', currentAdmin.id)).toEqual([])
})
