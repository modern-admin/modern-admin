import { describe, expect, test } from 'bun:test'
import { ModernAdmin } from '../src/modern-admin.js'
import { BaseProperty } from '../src/adapters/base-property.js'
import { ForbiddenError, RecordNotFoundError, ValidationError } from '../src/errors'
import type { ActionContext, ListActionResponse, RecordActionResponse } from '../src/actions'
import type { FindOptions, ParamsType } from '../src/adapters/types.js'
import { MemoryCacheProvider } from '../src/ports'
import type { PropertyContext } from '../src/decorators'
import { Filter } from '../src/filter/filter.js'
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

  test('shared caches isolate role permissions by deployment and fence stale reads', async () => {
    const cache = new MemoryCacheProvider()
    const withRoles = (namespace: string, actions: string[]) =>
      new ModernAdmin({
        cache,
        rolesResourceId: 'roles',
        tenancy: { ...tenancy, namespace },
        resources: [
          {
            resource: new FakeResource({
              name: 'roles',
              rows: [{ id: 'reader', permissions: { posts: actions } }],
            }),
            options: { tenancy: { mode: 'platform' } },
          },
        ],
      })
    const first = withRoles('first', ['list', 'show'])
    const second = withRoles('second', ['list'])
    const replica = withRoles('first', ['list', 'show'])
    expect(await first.getRolePermissions('reader')).toEqual({ posts: ['list', 'show'] })
    expect(await second.getRolePermissions('reader')).toEqual({ posts: ['list'] })
    expect(await replica.getRolePermissions('reader')).toEqual({ posts: ['list', 'show'] })
    await first.invalidateRolePermissionsCache('reader')

    const roles = first.findResource('roles')
    const findOne = roles.findOne.bind(roles)
    const started = Promise.withResolvers<void>()
    const finish = Promise.withResolvers<void>()
    roles.findOne = async (id) => {
      const row = await findOne(id)
      started.resolve()
      await finish.promise
      return row
    }
    const pending = first.getRolePermissions('reader')
    await started.promise
    try {
      await roles.update('reader', { permissions: { posts: ['list'] } })
      await replica.invalidateRolePermissionsCache('reader')
    } finally {
      finish.resolve()
    }
    await pending
    expect(await first.getRolePermissions('reader')).toEqual({ posts: ['list'] })
  })

  test('config evaluates access with a scoped resource and exposes tenant activity features', async () => {
    class Posts extends FakeResource {
      override supportsTenantIsolation() {
        return true
      }

      override async count(filter: Filter) {
        const owner = this.ownerPredicate()
        return owner?.tenantId === 'alpha' ? super.count(filter) : 0
      }
    }
    const resource = new Posts({
      name: 'posts',
      properties: [
        new BaseProperty({ path: 'id', isId: true }),
        new BaseProperty({ path: 'name' }),
        new BaseProperty({ path: 'secret' }),
      ],
      rows: [{ id: '1', owner: 'alpha', name: 'Public', secret: 'Redacted' }],
    })
    const admin = new ModernAdmin({
      tenancy,
      features: { activity: true, analyticsAlerts: true, mediaGeneration: true },
      resources: [
        {
          resource,
          options: {
            titleProperty: 'secret',
            tenancy: { mode: 'tenant', field: 'owner' },
            actions: {
              list: {
                isAccessible: async ({ tenant, resource }: ActionContext) =>
                  tenant?.tenantId === 'alpha' &&
                  (await resource.count(new Filter({}, resource))) > 0,
              },
            },
            properties: {
              name: {
                isAccessible: ({ tenant, resource }: PropertyContext) =>
                  tenant?.tenantId === 'alpha' && tenant === resource.tenantContext,
              },
              secret: {
                isAccessible: ({ tenant }: PropertyContext) => tenant?.tenantId !== 'alpha',
              },
            },
          },
        },
      ],
    })
    const alpha = (await admin.resolveTenantPrincipal(identity, 'alpha'))!
    const beta = (await admin.resolveTenantPrincipal(identity, 'beta'))!
    const config = await admin.toJSON(alpha)
    expect(config.features).toMatchObject({
      activity: true,
      analyticsAlerts: true,
      mediaGeneration: false,
    })
    expect(config.resources[0]?.actions.some(({ name }) => name === 'list')).toBeTrue()
    expect(config.resources[0]?.properties.some(({ path }) => path === 'name')).toBeTrue()
    expect(config.resources[0]?.properties.some(({ path }) => path === 'secret')).toBeFalse()
    const { record } = await admin.invoke<RecordActionResponse>(
      { method: 'get', params: { action: 'show', resourceId: 'posts', recordId: '1' } },
      alpha,
    )
    expect(record.params).toEqual({ id: '1', name: 'Public' })
    expect(record.title).toBe('1')
    expect(
      (await admin.toJSON(beta)).resources[0]?.actions.some(({ name }) => name === 'list'),
    ).toBeFalse()
  })

  test('restore checks edit access on the archived record in its verified organization', async () => {
    let singleReads = 0
    class Posts extends FakeResource {
      override supportsTenantIsolation() {
        return true
      }

      override supportsRecordLifecycle(field: string, kind: 'version' | 'archive') {
        return field === 'deletedAt' && kind === 'archive'
      }

      override async find(filter: Filter) {
        const owner = this.ownerPredicate()!
        const archive = this.archivePredicate()!
        return (await super.find(filter, {})).filter(
          (row) =>
            row.get(owner.field) === owner.tenantId &&
            Boolean(row.get(archive.field)) === archive.archived,
        )
      }

      override async findOne(id: string) {
        singleReads++
        return (await this.find(new Filter({}, this))).find((row) => row.id() === id) ?? null
      }

      override async restore(id: string) {
        if (!(await this.findOne(id))) throw new RecordNotFoundError(id, this.id())
        return this.update(id, this.archiveData(null))
      }
    }
    const deletedAt = new Date()
    const resource = new Posts({
      name: 'posts',
      rows: [
        { id: 'active', owner: 'alpha', author: 'editor' },
        { id: 'own', owner: 'alpha', author: 'editor', deletedAt, source: 9007199254740993n },
        { id: 'other', owner: 'alpha', author: 'colleague', deletedAt },
        { id: 'outside', owner: 'beta', author: 'editor', deletedAt },
      ],
    })
    const admin = new ModernAdmin({
      tenancy,
      resources: [
        {
          resource,
          options: {
            tenancy: { mode: 'tenant', field: 'owner' },
            recycleBin: { field: 'deletedAt' },
            actions: {
              edit: {
                isAccessible: ({ record, currentAdmin }: ActionContext) =>
                  record!.get('author') === currentAdmin?.id &&
                  (!record!.get('deletedAt') || typeof record!.get('source') === 'bigint'),
              },
            },
          },
        },
      ],
    })
    const principal = await admin.resolveTenantPrincipal(identity, 'alpha')
    const list = (action: 'list' | 'trash') =>
      admin.invoke<ListActionResponse>(
        { method: 'get', params: { resourceId: 'posts', action } },
        principal,
      )
    const restore = (recordId: string) =>
      admin.invoke<RecordActionResponse>(
        { method: 'post', params: { resourceId: 'posts', action: 'restore', recordId } },
        principal,
      )

    expect((await list('list')).records[0]?.recordActions).not.toContain('restore')
    const { records } = await list('trash')
    expect(singleReads).toBe(0)
    expect(records.find(({ id }) => id === 'own')?.recordActions).toContain('restore')
    expect(records.find(({ id }) => id === 'other')?.recordActions).not.toContain('restore')
    expect(
      await admin.canAccess(
        'posts',
        'edit',
        principal,
        resource.build({
          id: 'outside',
          author: 'editor',
          deletedAt,
        }),
        { archived: true },
      ),
    ).toBeFalse()
    await expect(restore('other')).rejects.toThrow(ForbiddenError)
    await expect(restore('outside')).rejects.toThrow(RecordNotFoundError)
    expect((await restore('own')).record.id).toBe('own')
    expect((await list('list')).records.map(({ id }) => id)).toContain('own')
    expect((await list('trash')).records.map(({ id }) => id)).not.toContain('own')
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
