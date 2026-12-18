import { expect, test } from 'bun:test'
import { ModernAdmin, uuidv7 } from '@modern-admin/core'
import { BulkEditService } from '../src/bulk-edit.service.js'
import { DataExportService, type ExportJob } from '../src/data-export.service.js'
import { transferQueueOptions, transferScope } from '../src/transfer-access.js'

test('transfer workers and job lookups reject jobs from a different deployment', async () => {
  const instance = (namespace: string) =>
    new ModernAdmin({
      tenancy: {
        namespace,
        resolve: async () => ({ tenantId: 'blue', role: 'editor', accessVersion: '1' }),
      },
    })
  const store = instance('store')
  const replica = instance('store')
  const library = instance('library')
  const identity = { id: 'editor' }
  const principal = (await store.resolveTenantPrincipal(identity, 'blue'))!
  const replicaPrincipal = (await replica.resolveTenantPrincipal(identity, 'blue'))!
  const libraryPrincipal = (await library.resolveTenantPrincipal(identity, 'blue'))!
  const scope = await transferScope(store, principal)
  expect(await transferScope(replica, replicaPrincipal)).toBe(scope)
  expect(await transferScope(library, libraryPrincipal)).not.toBe(scope)
  expect(transferQueueOptions(replica.options)).toEqual(transferQueueOptions(store.options))
  expect(transferQueueOptions(library.options).prefix).not.toBe(
    transferQueueOptions(store.options).prefix,
  )
  expect(transferQueueOptions({})).toEqual({})

  const data = {
    owner: principal.id,
    namespace: 'store',
    tenantId: 'blue',
    resourceId: 'items',
    scope,
  }
  const id = uuidv7()
  const exportJob = {
    id,
    timestamp: Date.now(),
    data: { ...data, input: { format: 'json', columns: ['name'] } },
  } as ExportJob
  const exports = new DataExportService(
    { getJob: async () => exportJob } as unknown as ConstructorParameters<
      typeof DataExportService
    >[0],
    library,
    {},
  )
  await expect(exports.run(exportJob)).rejects.toThrow('accessChanged')
  await expect(exports.download('items', id, libraryPrincipal)).rejects.toThrow('Not Found')

  const bulkJob = {
    id,
    timestamp: Date.now(),
    data: { ...data, changes: { name: 'Updated' }, targets: [] },
  } as unknown as Parameters<BulkEditService['run']>[0]
  const bulk = new BulkEditService(
    { getJob: async () => bulkJob } as unknown as ConstructorParameters<typeof BulkEditService>[0],
    library,
    {},
  )
  await expect(bulk.run(bulkJob, 'worker')).rejects.toThrow('accessChanged')
  await expect(bulk.report('items', id, libraryPrincipal)).rejects.toThrow('Not Found')
})
