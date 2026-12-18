import { describe, expect, test } from 'bun:test'
import { ResourceDecorator } from '../src/decorators/resource-decorator.js'
import { BaseProperty } from '../src/adapters/base-property.js'
import { FakeResource } from './_helpers/fake-adapter.js'
import type { ResourceOptions } from '../src/decorators/resource-options.js'

const decorate = (props: BaseProperty[], options: ResourceOptions = {}): ResourceDecorator =>
  new ResourceDecorator(new FakeResource({ name: 'users', rows: [], properties: props }), {
    id: 'users',
    ...options,
  })

describe('ResourceDecorator propertyOrder', () => {
  test('sorts view-visible properties by position (default, no explicit list)', () => {
    const decorator = decorate([
      new BaseProperty({ path: 'a', position: 2 }),
      new BaseProperty({ path: 'b', position: 1 }),
      new BaseProperty({ path: 'c', position: 3 }),
    ])
    expect(decorator.toJSON().propertyOrder.list).toEqual(['b', 'a', 'c'])
  })

  test('listProperties acts as an explicit whitelist + order, overriding visibility', () => {
    const decorator = decorate(
      [
        new BaseProperty({ path: 'id', isId: true, position: 1 }),
        new BaseProperty({ path: 'name', position: 2 }),
        new BaseProperty({ path: 'createdAt', position: 3 }),
      ],
      {
        listProperties: ['createdAt', 'id'],
        // id would normally be hidden from list — the explicit list still wins.
        properties: { id: { isVisible: { list: false } } },
      },
    )
    expect(decorator.toJSON().propertyOrder.list).toEqual(['createdAt', 'id'])
  })

  test('excludes list-hidden properties from the default order', () => {
    const decorator = decorate(
      [
        new BaseProperty({ path: 'id', isId: true, position: 1 }),
        new BaseProperty({ path: 'name', position: 2 }),
      ],
      { properties: { id: { isVisible: { list: false } } } },
    )
    expect(decorator.toJSON().propertyOrder.list).toEqual(['name'])
  })

  test('virtual option-only fields keep a trailing position under the sort', () => {
    const decorator = decorate(
      [new BaseProperty({ path: 'a', position: 1 }), new BaseProperty({ path: 'b', position: 2 })],
      { properties: { extra: { type: 'string' } } },
    )
    expect(decorator.toJSON().propertyOrder.edit).toEqual(['a', 'b', 'extra'])
  })

  test('new visibility can differ from edit visibility', () => {
    const decorator = decorate([new BaseProperty({ path: 'immutableAfterCreate' })], {
      properties: {
        immutableAfterCreate: { isVisible: { new: true, edit: false } },
      },
    })

    const json = decorator.toJSON()
    expect(json.properties[0]?.visibility.new).toBe(true)
    expect(json.properties[0]?.visibility.edit).toBe(false)
    expect(json.propertyOrder.new).toEqual(['immutableAfterCreate'])
    expect(json.propertyOrder.edit).toEqual([])
  })

  test('new view falls back to edit visibility and property order', () => {
    const decorator = decorate(
      [new BaseProperty({ path: 'name' }), new BaseProperty({ path: 'code' })],
      {
        properties: { code: { isVisible: { edit: false } } },
        editProperties: ['name'],
      },
    )

    const json = decorator.toJSON()
    expect(json.properties.find((property) => property.path === 'code')?.visibility.new).toBe(false)
    expect(json.propertyOrder.new).toEqual(['name'])
  })

  test('newProperties overrides editProperties for creation forms', () => {
    const decorator = decorate(
      [new BaseProperty({ path: 'name' }), new BaseProperty({ path: 'code' })],
      {
        editProperties: ['name'],
        newProperties: ['code', 'name'],
      },
    )

    expect(decorator.toJSON().propertyOrder.new).toEqual(['code', 'name'])
    expect(decorator.toJSON().propertyOrder.edit).toEqual(['name'])
  })
})

test('alternate layouts only expose accessible stored fields', () => {
  const decorator = decorate(
    [
      new BaseProperty({ path: 'stage', availableValues: ['todo', 'done'] }),
      new BaseProperty({ path: 'plannedAt', type: 'datetime' }),
      new BaseProperty({ path: 'name' }),
      new BaseProperty({ path: 'email' }),
    ],
    {
      views: {
        kanban: { groupBy: 'stage', cardTitle: 'name', cardSubtitle: 'email' },
        calendar: { dateProperty: 'plannedAt' },
      },
    },
  )
  expect(decorator.viewsFor(new Set(['stage']))).toEqual({
    kanban: { groupBy: 'stage', columns: [{ value: 'todo' }, { value: 'done' }] },
  })
  expect(decorator.viewsFor(new Set(['stage', 'name']))?.kanban?.cardTitle).toBe('name')
  expect(decorator.viewsFor(new Set(['stage', 'name']))?.kanban?.cardSubtitle).toBeUndefined()
  expect(decorator.viewsFor(new Set(['plannedAt']))).toEqual({
    calendar: { dateProperty: 'plannedAt' },
  })
  expect(decorator.viewsFor(new Set())).toBeUndefined()
})
