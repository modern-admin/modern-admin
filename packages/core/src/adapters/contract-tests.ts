import { Filter } from '../filter/filter.js'
import type { BaseResource } from './base-resource.js'
import type { ParamsType } from './types.js'

export interface AdapterContractFixture {
  resource: BaseResource
  /** Writable string used to distinguish rows, sort and check filters. */
  labelField: string
  /** Supply required host fields and an ID where the database requires one. */
  input(label: string): ParamsType
  /** Isolate the fixture from application data and release resources even on failure. */
  dispose(): void | Promise<void>
  /** Test atomic conditional writes and transactions when the adapter supports them. */
  atomicUpdates?: boolean
  transactions?: boolean
}

export interface AdapterContractCheck {
  name: string
  run(): Promise<void>
}

/** Runner-neutral CRUD and consistency checks. Each check creates a fresh fixture. */
export function adapterContractTests(
  createFixture: () => AdapterContractFixture | Promise<AdapterContractFixture>,
): AdapterContractCheck[] {
  const check = (
    name: string,
    test: (fixture: AdapterContractFixture) => Promise<void>,
  ): AdapterContractCheck => ({
    name,
    async run() {
      const fixture = await createFixture()
      try {
        await test(fixture)
      } finally {
        await fixture.dispose()
      }
    },
  })
  const assert = (condition: unknown, detail: string): void => {
    if (!condition) throw new Error(`Adapter contract: ${detail}`)
  }
  return [
    check(
      'creates, reads, updates and deletes a record',
      async ({ resource, input, labelField }) => {
        const created = resource.build(await resource.create(input('first')))
        const id = created.id()
        assert(
          id && created.get(labelField) === 'first',
          'create must return the persisted ID and values',
        )
        assert(
          (await resource.findOne(id))?.get(labelField) === 'first',
          'findOne must return the persisted row',
        )
        assert(
          (await resource.findMany([id, id])).map((record) => record.id()).join() === id,
          'findMany must return one row per stored ID',
        )
        await resource.update(id, { [labelField]: 'second' })
        assert(
          (await resource.findOne(id))?.get(labelField) === 'second',
          'update must change the stored value',
        )
        await resource.delete(id)
        assert((await resource.findOne(id)) === null, 'deleted records must be absent')
      },
    ),
    check(
      'filters, counts and respects sorting and pagination',
      async ({ resource, input, labelField }) => {
        for (const label of ['charlie', 'alpha', 'bravo']) await resource.create(input(label))
        const filter = new Filter(
          { [labelField]: { operator: 'in', values: ['alpha', 'bravo'] } },
          resource,
        )
        assert((await resource.count(filter)) === 2, 'count must apply the supplied filter')
        const page = await resource.find(filter, {
          limit: 1,
          offset: 1,
          sort: { sortBy: labelField, direction: 'asc' },
        })
        assert(
          page.length === 1 && page[0]!.get(labelField) === 'bravo',
          'find must apply filter, ordering and offset before the limit',
        )
      },
    ),
    check(
      'conditional updates reject stale values under concurrency',
      async ({ resource, input, labelField, atomicUpdates }) => {
        if (!atomicUpdates) return
        if (!resource.updateIf) throw new Error('Adapter contract: updateIf is required')
        const id = resource.build(await resource.create(input('initial'))).id()
        const results = await Promise.all(
          ['first', 'second'].map((value) =>
            resource.updateIf!(id, { [labelField]: value }, { [labelField]: 'initial' }),
          ),
        )
        assert(
          results.filter(Boolean).length === 1,
          'exactly one update may change the observed version',
        )
        assert(
          (await resource.findOne(id))?.get(labelField) === results.find(Boolean)?.[labelField],
          'the winner must persist',
        )
      },
    ),
    check(
      'rolls back writes when a transaction fails',
      async ({ resource, input, labelField, transactions }) => {
        if (!transactions) return
        const id = resource.build(await resource.create(input('before'))).id()
        const failure = new Error('intentional rollback')
        try {
          await resource.transaction(async () => {
            await resource.update(id, { [labelField]: 'during' })
            assert(
              (await resource.findOne(id))?.get(labelField) === 'during',
              'transaction reads must see its writes',
            )
            throw failure
          })
          throw new Error('Adapter contract: transaction swallowed the failure')
        } catch (error) {
          if (error !== failure) throw error
        }
        assert(
          (await resource.findOne(id))?.get(labelField) === 'before',
          'transaction must roll back its writes',
        )
      },
    ),
  ]
}
