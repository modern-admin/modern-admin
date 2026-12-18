import { expect, test } from 'bun:test'
import { Readable } from 'node:stream'
import { BaseProperty, ModernAdmin, uuidv7, type ParamsType } from '@modern-admin/core'
import { CsvImportController } from '../src/csv-import.controller.js'
import { FakeResource } from './_helpers/fake-adapter.js'

test('CSV updates use the observed revision and report concurrent edits', async () => {
  class VersionedResource extends FakeResource {
    override supportsRecordLifecycle(field: string, mode: 'version' | 'archive') {
      return field === 'revision' && mode === 'version'
    }

    override properties() {
      return [
        ...super.properties(),
        new BaseProperty({ path: 'revision' }),
        new BaseProperty({ path: 'notes' }),
      ]
    }

    override async updateIf(id: string, params: ParamsType, expected: ParamsType) {
      if (racing) await this.update(id, { revision: uuidv7(), notes: 'Concurrent edit' })
      const current = await this.findOne(id)
      return current?.get('revision') === expected.revision
        ? this.update(id, this.lifecycleData(params))
        : null
    }
  }

  let racing = false
  const id = uuidv7()
  const resource = new VersionedResource({
    name: 'items',
    rows: [{ id, name: 'Sample', revision: uuidv7(), notes: 'Original' }],
  })
  const admin = new ModernAdmin({
    resources: [{ resource, options: { optimisticLock: { field: 'revision' } } }],
  })
  const controller = new CsvImportController(admin, {
    dataTransfer: { imports: { items: { matchBy: 'name' } } },
  })
  const csvRequest = () => {
    const body = JSON.stringify({
      csv: 'name,notes\nSample,Imported',
      delimiter: ',',
      mapping: ['name', 'notes'],
      duplicates: 'update',
      lines: [{ line: 2, expected: 'update' }],
    })
    return Object.assign(Readable.from([Buffer.from(body)]), {
      headers: { 'content-type': 'application/vnd.modern-admin.csv+json' },
      currentAdmin: { id: 'editor' },
    }) as unknown as Parameters<CsvImportController['apply']>[1]
  }

  expect((await controller.preview('items', csvRequest())).rows[0]?.status).toBe('update')
  expect((await controller.apply('items', csvRequest())).rows[0]?.status).toBe('updated')
  expect((await resource.findOne(id))?.get('notes')).toBe('Imported')
  racing = true
  expect((await controller.apply('items', csvRequest())).rows[0]).toMatchObject({
    status: 'error',
    issues: [{ key: 'transfer:rowChanged' }],
  })
  expect((await resource.findOne(id))?.get('notes')).toBe('Concurrent edit')
})
