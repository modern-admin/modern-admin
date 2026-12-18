import { describe, expect, it } from 'bun:test'
import { drilldownFilters } from '../src/dashboard/drilldown.js'
import { buildHref, parseLocation, type Route } from '../src/router.js'

describe('dashboard drill-down filters', () => {
  const window = {
    from: '2026-03-01T10:02:09.567Z',
    to: '2026-03-01T10:12:09.566Z',
  }
  const query = { dateField: 'createdAt' }

  it('clips partial buckets to the exact returned window', () => {
    expect(
      drilldownFilters(query, window, '5m', '2026-03-01T10:00:00.000Z', '__total__', undefined),
    ).toEqual({
      createdAt: {
        operator: 'between',
        from: window.from,
        to: '2026-03-01T10:04:59.999Z',
      },
    })
    expect(
      drilldownFilters(query, window, '5m', '2026-03-01T10:10:00.000Z', '__total__', undefined),
    ).toEqual({
      createdAt: {
        operator: 'between',
        from: '2026-03-01T10:10:00.000Z',
        to: window.to,
      },
    })
  })

  it('round-trips an exact group key and preserves the chart filters', () => {
    const region = 'eq:North, West'
    const filters = drilldownFilters(
      { ...query, groupBy: 'region', filters: { published: { operator: 'eq', value: 'false' } } },
      { from: '2026-02-01', to: '2026-03-31' },
      'month',
      '2026-02-01',
      region,
      { type: 'string', isArray: false },
    )
    expect(filters).toEqual({
      createdAt: {
        operator: 'between',
        from: '2026-02-01T00:00:00.000Z',
        to: '2026-02-28T23:59:59.999Z',
      },
      region: { operator: 'in', values: [region] },
      published: { operator: 'eq', value: 'false' },
    })
    const target: Route = { name: 'list', resourceId: 'posts', query: { filters } }
    const url = new URL(buildHref(target), 'https://admin.example')
    expect(parseLocation(url.pathname, url.search)).toEqual(target)
  })

  it('intersects an existing date range with the bucket and skips composite groups', () => {
    const from = '2026-03-01T10:06:00.000Z'
    const filtered = { ...query, filters: { createdAt: { from } } }
    expect(
      drilldownFilters(filtered, window, '5m', '2026-03-01T10:05:00.000Z', '__total__', undefined),
    ).toEqual({
      createdAt: { operator: 'between', from, to: '2026-03-01T10:09:59.999Z' },
    })
    expect(
      drilldownFilters(
        { ...query, groupBy: 'region' },
        window,
        '5m',
        '2026-03-01T10:05:00.000Z',
        '__other__',
        { type: 'string', isArray: false },
      ),
    ).toBeUndefined()
  })
})
