import { expect, test } from 'bun:test'
import { Readable } from 'node:stream'
import {
  BaseProperty,
  ModernAdmin,
  uuidv7,
  type CsvImportInput,
  type ParamsType,
} from '@modern-admin/core'
import { CsvImportController } from '../src/csv-import.controller.js'
import { FakeResource } from './_helpers/fake-adapter.js'

function csvRequest(input: CsvImportInput) {
  return Object.assign(Readable.from([Buffer.from(JSON.stringify(input))]), {
    headers: { 'content-type': 'application/vnd.modern-admin.csv+json' },
    currentAdmin: { id: 'editor' },
  }) as unknown as Parameters<CsvImportController['apply']>[1]
}

test('CSV updates use the previewed identity and revision and report concurrent edits', async () => {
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
  const input: CsvImportInput = {
    csv: 'name,notes\nSample,Imported',
    delimiter: ',',
    mapping: ['name', 'notes'],
    duplicates: 'update',
  }
  const previewUpdate = async (): Promise<NonNullable<CsvImportInput['lines']>[number]> => {
    const { rows } = await controller.preview('items', csvRequest(input))
    expect(rows[0]).toMatchObject({
      line: 2,
      status: 'update',
      target: { recordId: id, version: (await resource.findOne(id))?.get('revision') },
    })
    return { line: 2, expected: 'update', target: rows[0]!.target }
  }

  const apply = (...lines: NonNullable<CsvImportInput['lines']>) =>
    controller.apply('items', csvRequest({ ...input, lines }))
  const changed = { status: 'error', issues: [{ key: 'transfer:rowChanged' }] }

  expect((await apply({ line: 2, expected: 'update' })).rows[0]).toMatchObject(changed)
  expect((await apply(await previewUpdate())).rows[0]?.status).toBe('updated')
  expect((await resource.findOne(id))?.get('notes')).toBe('Imported')

  const stale = await previewUpdate()
  await resource.update(id, { revision: uuidv7(), notes: 'Saved since preview' })
  expect((await apply(stale)).rows[0]).toMatchObject(changed)
  expect((await resource.findOne(id))?.get('notes')).toBe('Saved since preview')

  const fresh = await previewUpdate()
  racing = true
  expect((await apply(fresh)).rows[0]).toMatchObject(changed)
  expect((await resource.findOne(id))?.get('notes')).toBe('Concurrent edit')
  racing = false

  const replaced = await previewUpdate()
  const replacementId = uuidv7()
  await resource.update(id, { id: replacementId, notes: 'Replacement' })
  expect((await apply(replaced)).rows[0]).toMatchObject(changed)
  expect((await resource.findOne(replacementId))?.get('notes')).toBe('Replacement')
})

test('CSV rejects unsafe numeric matching keys before querying the adapter', async () => {
  class NumberedResource extends FakeResource {
    override properties() {
      return [...super.properties(), new BaseProperty({ path: 'serial', type: 'float' })]
    }

    override async find(): ReturnType<FakeResource['find']> {
      throw new Error('Rejected key must not reach the adapter')
    }
  }

  const resource = new NumberedResource({ name: 'items', rows: [] })
  const controller = new CsvImportController(new ModernAdmin({ resources: [resource] }), {
    dataTransfer: { imports: { items: { matchBy: 'serial' } } },
  })
  const input: CsvImportInput = {
    csv: 'serial,name\n9007199254740993,Imported\n1.0000000000000001,Imported',
    delimiter: ',',
    mapping: ['serial', 'name'],
    duplicates: 'update',
  }
  expect((await controller.preview('items', csvRequest(input))).rows).toEqual([
    { line: 2, status: 'error', issues: [{ key: 'transfer:invalidCell', field: 'serial' }] },
    { line: 3, status: 'error', issues: [{ key: 'transfer:invalidCell', field: 'serial' }] },
  ])
})

test('CSV rejects lossy values in scalar and array columns while accepting exact decimals', async () => {
  class NumberedResource extends FakeResource {
    override properties() {
      return [
        ...super.properties(),
        new BaseProperty({ path: 'serial', type: 'number' }),
        new BaseProperty({ path: 'measurements', type: 'float', isArray: true }),
      ]
    }
  }
  const resource = new NumberedResource({ name: 'items', rows: [] })
  const controller = new CsvImportController(new ModernAdmin({ resources: [resource] }), {
    dataTransfer: { imports: { items: { matchBy: 'name' } } },
  })
  const input: CsvImportInput = {
    csv: 'name,serial,measurements\nA,9007199254740993,[1.0000000000000001]\nB,1.0e1,[0.1250]',
    delimiter: ',',
    mapping: ['name', 'serial', 'measurements'],
    duplicates: 'update',
  }
  expect((await controller.apply('items', csvRequest(input))).rows).toEqual([
    {
      line: 2,
      status: 'error',
      issues: [
        { key: 'transfer:invalidCell', field: 'measurements' },
        { key: 'transfer:invalidCell', field: 'serial' },
      ],
    },
    { line: 3, status: 'created', issues: [] },
  ])
})
