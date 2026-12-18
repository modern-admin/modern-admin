import { describe, expect, test } from 'bun:test'
import { MemoryConfigStore, ModernAdmin, type ActionContext } from '@modern-admin/core'
import { FakeDatabase, FakeResource } from './_helpers/fake-adapter.js'
import { SavedViewsController } from '../src/saved-views.controller.js'
import { PermissionsMatrixController } from '../src/permissions-matrix.controller.js'

const owner = { currentAdmin: { id: 'editor', role: 'admin' } }
const viewer = { currentAdmin: { id: 'reader', role: 'viewer' } }
const filters = { name: { operator: 'eq', value: 'sample' } } as const

function setup() {
  const configStore = new MemoryConfigStore()
  const run = () => {
    throw new Error('Access preview must never run the handler')
  }
  const options = {
    adapters: [{ Database: FakeDatabase, Resource: FakeResource }],
    rolesResourceId: 'roles',
    configStore,
    resources: [
      {
        resource: {
          name: 'roles',
          rows: [
            { id: 'admin', permissions: { '*': ['*'] } },
            { id: 'viewer', permissions: { documents: ['list', 'show'] } },
          ],
        },
        options: { properties: { permissions: { type: 'json' as const } } },
      },
      {
        resource: {
          name: 'documents',
          rows: [
            { id: 'locked', name: 'locked' },
            { id: 'open', name: 'sample' },
          ],
        },
        options: {
          properties: {
            name: {
              isAccessible: ({ currentAdmin }: ActionContext) => currentAdmin?.role === 'admin',
            },
          },
          actions: {
            publish: {
              actionType: 'record' as const,
              isAccessible: ({ currentAdmin, record }: ActionContext) =>
                currentAdmin?.role === 'viewer' &&
                currentAdmin.id === owner.currentAdmin.id &&
                record?.id() === 'open',
              handler: run,
            },
          },
        },
      },
    ],
  }
  const admin = new ModernAdmin(options)
  return { admin, options }
}

const settings = {
  perPage: 10,
  sortBy: 'name',
  direction: 'desc' as const,
  columnOrder: ['name', 'id'],
  hiddenColumns: ['name'],
}

describe('saved views', () => {
  test('personal views follow the owner and shared views recheck access on each read', async () => {
    const { admin, options } = setup()
    const saved = new SavedViewsController(admin, options)
    const personal = await saved.create(
      'documents',
      { name: 'Personal', visibility: 'personal', settings: { ...settings, filters } },
      owner,
    )
    const shared = await saved.create(
      'documents',
      { name: 'Shared', visibility: 'shared', settings: { ...settings, filters } },
      owner,
    )
    const unfiltered = await saved.create(
      'documents',
      { name: 'All', visibility: 'shared', settings },
      owner,
    )

    const secondSession = new SavedViewsController(admin, options)
    expect(
      (await secondSession.list('documents', owner)).views.find(({ id }) => id === personal.id)
        ?.settings,
    ).toEqual({ ...settings, filters })
    const reader = await saved.list('documents', viewer)
    expect(reader.views.map(({ id }) => id).sort()).toEqual([shared.id, unfiltered.id].sort())
    expect(reader.views.find(({ id }) => id === shared.id)).toMatchObject({
      canManage: false,
      settings: null,
    })
    expect(reader.views.find(({ id }) => id === unfiltered.id)?.settings).toEqual({
      perPage: 10,
      columnOrder: ['id'],
      hiddenColumns: [],
    })
    await expect(saved.list('roles', viewer)).rejects.toThrow('Forbidden')
    await expect(
      saved.create('documents', { name: 'Other', visibility: 'shared', settings }, viewer),
    ).rejects.toThrow('Forbidden')
    await expect(saved.delete('documents', 'shared', shared.id, viewer)).rejects.toThrow(
      'Forbidden',
    )
    await expect(saved.delete('documents', 'personal', personal.id, viewer)).rejects.toThrow(
      'Not Found',
    )

    await saved.update('documents', 'shared', shared.id, { name: 'Changed', settings }, owner)
    expect(
      (await saved.list('documents', viewer)).views.find(({ id }) => id === shared.id),
    ).toMatchObject({ name: 'Changed' })
    await saved.delete('documents', 'shared', shared.id, owner)
    expect((await saved.list('documents', viewer)).views.map(({ id }) => id)).toEqual([
      unfiltered.id,
    ])
  })
})

describe('permissions matrix', () => {
  test('saving an empty matrix revokes previously cached role grants', async () => {
    const { admin } = setup()
    expect(await admin.canAccess('documents', 'list', viewer.currentAdmin)).toBe(true)
    await admin.invoke(
      {
        method: 'post',
        params: { resourceId: 'roles', action: 'edit', recordId: 'viewer' },
        payload: { permissions: {} },
      },
      owner.currentAdmin,
    )
    expect(await admin.getRolePermissions('viewer')).toEqual({})
    expect(await admin.canAccess('documents', 'list', viewer.currentAdmin)).toBe(false)
  })

  test('previews unsaved wildcard grants and record rules without executing the action', async () => {
    const { admin } = setup()
    const matrix = new PermissionsMatrixController(admin)
    const catalog = await matrix.catalog('viewer', owner)
    expect(catalog.find(({ id }) => id === 'documents')?.actions).toContain('publish')
    await expect(matrix.catalog('viewer', viewer)).rejects.toThrow('Forbidden')

    const draft = {
      roleId: 'viewer',
      roleName: 'viewer',
      resourceId: 'documents',
      permissions: { '*': ['list'], documents: ['publish'] },
    }
    expect(await matrix.preview(draft, owner)).toMatchObject({
      list: 'allowed',
      publish: 'needsRecord',
      delete: 'denied',
    })
    expect(await matrix.preview({ ...draft, recordId: 'locked' }, owner)).toMatchObject({
      publish: 'denied',
    })
    expect(await matrix.preview({ ...draft, recordId: 'open' }, owner)).toMatchObject({
      publish: 'allowed',
    })
    await expect(matrix.preview({ ...draft, recordId: 'missing' }, owner)).rejects.toThrow(
      'Not Found',
    )
    expect(await admin.getRolePermissions('viewer')).toEqual({ documents: ['list', 'show'] })
  })

  test('nested access checks use draft grants during role previews', async () => {
    const { admin } = setup()
    const [resource] = admin.registerResources({
      resources: [
        {
          resource: new FakeResource({ name: 'imports', rows: [] }),
          options: {
            actions: {
              prepare: {
                actionType: 'resource',
                handler: () => {
                  throw new Error('Access preview must never run the handler')
                },
                isAccessible: ({ admin, resource, currentAdmin }: ActionContext) =>
                  admin.canAccess(resource.decorate().id, 'list', currentAdmin),
              },
            },
          },
        },
      ],
    })
    const permissions = { imports: ['prepare', 'list'] }
    const results = await admin.previewRolePermissions(
      resource!,
      'viewer',
      permissions,
      owner.currentAdmin,
    )
    expect(results.prepare).toBe('allowed')
    expect(await admin.canAccess('imports', 'prepare', viewer.currentAdmin)).toBeFalse()
    expect(await admin.getRolePermissions('viewer')).toEqual({ documents: ['list', 'show'] })
  })
})
