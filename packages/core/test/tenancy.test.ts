import { describe, expect, test } from 'bun:test'
import { ModernAdmin } from '../src/modern-admin.js'
import { BaseProperty } from '../src/adapters/base-property.js'
import { ForbiddenError, ValidationError } from '../src/errors'
import type { ActionContext, ListActionResponse, RecordActionResponse } from '../src/actions'
import type { FindOptions, ParamsType } from '../src/adapters/types.js'
import type { Filter } from '../src/filter/filter.js'
import type { TenantOptions } from '../src/tenancy.js'
import { FakeResource } from './_helpers/fake-adapter.js'

const identity = { id: 'editor', role: 'global' }
const tenancy: TenantOptions = {
  async resolve(_, id) {
    return id ? { tenantId: id, role: 'reader', accessVersion: '1' } : null
  },
}

describe('opt-in organization boundaries', () => {
  test('ordinary actions use the original adapter, identity, and transaction behavior', async () => {
    const resource = new FakeResource({ name: 'posts', rows: [] })
    const admin = new ModernAdmin({ resources: [resource] })
    const unexpected = () => {
      throw new Error('ordinary invocation entered tenant code')
    }
    resource.forTenant = unexpected
    resource.transaction = unexpected
    admin.resolveTenantPrincipal = unexpected
    expect(admin.resourceForPrincipal('posts', identity)).toBe(resource)
    expect(await admin.canAccess('posts', 'new', identity)).toBeTrue()
    const result = await admin.invoke(
      {
        params: { resourceId: 'posts', action: 'new' },
        method: 'post',
        payload: { name: 'Plain' },
      },
      identity,
    )
    expect(result).toMatchObject({ record: { params: { name: 'Plain' } } })
    expect(admin.tenantContext(identity)).toBeUndefined()
  })

  test('registration fails closed, including late feature modules', () => {
    const admin = new ModernAdmin({ tenancy })
    const resource = new FakeResource({ name: 'posts', rows: [] })
    expect(() => admin.registerResources({ resources: [resource] })).toThrow(
      'explicit tenancy policy',
    )
    expect(() =>
      admin.registerResources({
        resources: [{ resource, options: { tenancy: { mode: 'tenant', field: 'owner' } } }],
      }),
    ).toThrow('cannot enforce')
    expect(admin.resources).toHaveLength(0)
  })

  test('membership is verified once per principal and checked again on revocation', async () => {
    let calls = 0
    let active = true
    const admin = new ModernAdmin({
      tenancy: {
        async resolve(user, id) {
          calls++
          return active ? tenancy.resolve(user, id) : null
        },
      },
    })
    const principal = await admin.resolveTenantPrincipal(identity, 'alpha')
    expect(principal?.role).toBe('reader')
    expect(identity.role).toBe('global')
    expect(admin.tenantContext({ ...principal!, tenantId: 'alpha' })).toBeUndefined()
    expect(await admin.resolveTenantPrincipal(principal)).toBe(principal)
    await expect(admin.resolveTenantPrincipal(principal, 'beta')).rejects.toThrow(ForbiddenError)
    expect(calls).toBe(1)
    active = false
    await expect(admin.resolveTenantPrincipal(principal, 'alpha', true)).rejects.toThrow(
      ForbiddenError,
    )
    expect(calls).toBe(2)
  })

  test('API keys cannot select a different organization or fall back to a user membership', async () => {
    const key = { ...identity, apiKey: { id: 'key' } }
    await expect(new ModernAdmin({ tenancy }).resolveTenantPrincipal(key, 'alpha')).rejects.toThrow(
      ForbiddenError,
    )
    const admin = new ModernAdmin({
      tenancy: { ...tenancy, resolveApiKeyTenant: async () => 'alpha' },
    })
    expect(admin.tenantContext(await admin.resolveTenantPrincipal(key))?.tenantId).toBe('alpha')
    await expect(admin.resolveTenantPrincipal(key, 'beta')).rejects.toThrow(ForbiddenError)
  })

  test('one reference read per page still applies per-row access and field redaction', async () => {
    let batches = 0
    let singles = 0
    class Authors extends FakeResource {
      override supportsTenantIsolation() {
        return true
      }
      override async findMany(ids: string[]) {
        batches++
        const owner = this.ownerPredicate()!
        return (await super.findMany(ids)).filter((row) => row.get(owner.field) === owner.tenantId)
      }
      override async findOne(id: string) {
        singles++
        return super.findOne(id)
      }
      override async find(filter: Filter, options: FindOptions) {
        const emails = filter.get('email')
        if (emails?.operator !== 'in' || !Array.isArray(emails.value))
          return super.find(filter, options)
        const values = emails.value
        const owner = this.ownerPredicate()!
        const records = await super.find(filter, {})
        return records
          .filter(
            (row) =>
              row.get(owner.field) === owner.tenantId && values.includes(String(row.get('email'))),
          )
          .slice(0, options.limit)
      }

      override async create(params: ParamsType) {
        return super.create(await this.tenantWrite(params, true))
      }
    }
    const id = new BaseProperty({ path: 'id', isId: true })
    const owner = new BaseProperty({ path: 'owner' })
    const authors = new Authors({
      name: 'authors',
      properties: [
        id,
        owner,
        new BaseProperty({ path: 'name' }),
        new BaseProperty({ path: 'email' }),
        new BaseProperty({ path: 'secret' }),
      ],
      rows: ['visible', 'denied', 'foreign'].map((name) => ({
        id: name,
        owner: name === 'foreign' ? 'beta' : 'alpha',
        name,
        email: `${name}@example.test`,
        secret: 'private',
      })),
    })
    const posts = new Authors({
      name: 'posts',
      properties: [
        id,
        owner,
        new BaseProperty({ path: 'author', reference: 'authors' }),
        new BaseProperty({
          path: 'authorEmail',
          reference: 'authors',
          referenceFields: ['email'],
        }),
      ],
      rows: ['visible', 'visible', 'denied', 'foreign'].map((author, index) => ({
        id: String(index),
        owner: 'alpha',
        author,
      })),
    })
    const policy = { mode: 'tenant', field: 'owner' } as const
    const admin = new ModernAdmin({
      tenancy,
      resources: [
        { resource: posts, options: { tenancy: policy } },
        {
          resource: authors,
          options: {
            tenancy: policy,
            properties: { secret: { isAccessible: false } },
            actions: {
              show: {
                isAccessible: (ctx: ActionContext) =>
                  ctx.tenant?.tenantId === 'alpha' && ctx.record?.id() !== 'denied',
              },
            },
          },
        },
      ],
    })
    const principal = await admin.resolveTenantPrincipal(identity, 'alpha')
    const { records } = await admin.invoke<ListActionResponse>(
      { method: 'get', params: { resourceId: 'posts', action: 'list' } },
      principal,
    )
    expect(batches).toBe(1)
    expect(singles).toBe(0)
    for (const row of records.slice(0, 2)) {
      expect(row.populated.author).toMatchObject({ params: { name: 'visible' } })
      expect(row.populated.author).not.toHaveProperty('params.secret')
      expect(row.populated.author).not.toHaveProperty('params.owner')
    }
    for (const row of records.slice(2)) {
      expect(row.populated).toEqual({})
      expect(row.params).not.toHaveProperty('author')
    }
    const createPost = (authorEmail: string) =>
      admin.invoke<RecordActionResponse>(
        {
          method: 'post',
          params: { resourceId: 'posts', action: 'new' },
          payload: { authorEmail },
        },
        principal,
      )
    expect((await createPost('visible@example.test')).record.params.authorEmail).toBe(
      'visible@example.test',
    )
    await expect(createPost('denied@example.test')).rejects.toBeInstanceOf(ValidationError)
    await expect(createPost('foreign@example.test')).rejects.toBeInstanceOf(ValidationError)
  })
})
