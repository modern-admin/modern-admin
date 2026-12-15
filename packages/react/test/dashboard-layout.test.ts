import { expect, test } from 'bun:test'
import { chartDefZ, chartLayoutZ, dashboardBlobZ, uuidv7, type ChartDef } from '@modern-admin/core'
import { changeTile, dashboardLayout } from '../src/dashboard/layout.js'

function chart(overrides: Partial<ChartDef> = {}): ChartDef {
  return chartDefZ.parse({
    id: uuidv7(),
    resource: 'posts',
    dateField: 'createdAt',
    metric: 'count',
    visualisation: 'line',
    step: 'day',
    timeRange: { preset: '7d' },
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides,
  })
}

test('legacy widths flow in order, and saved positions take priority over new charts', () => {
  const charts = [chart(), chart(), chart({ width: 'full' }), chart()]
  const layout = dashboardLayout(charts)
  expect(layout.map(({ x, y, w }) => [x, y, w])).toEqual([
    [0, 0, 6],
    [6, 0, 6],
    [0, 8, 12],
    [0, 16, 6],
  ])
  const saved = chart({ layout: { x: 1, y: 0, w: 4, h: 5 } })
  expect(dashboardLayout([chart(), saved]).map((tile) => tile.y)).toEqual([0, 5])
  expect(
    dashboardBlobZ.parse({ version: 1, charts: [...charts, saved] }).charts.at(-1)?.layout,
  ).toEqual(saved.layout)
})

test('drag swaps occupied slots, resize pushes neighbors, and the snapshot stays intact', () => {
  const charts = [chart(), chart(), chart({ width: 'full' })]
  const tiles = dashboardLayout(charts)
  const first = tiles[0]!
  const swapped = changeTile(tiles, first.id, false, 6, 0)
  expect(swapped.find((t) => t.id === tiles[1]!.id)?.x).toBe(0)
  expect(swapped.find((t) => t.id === first.id)?.x).toBe(6)
  const resized = changeTile(tiles, first.id, true, 2, 1)
  expect(resized.map((t) => t.y)).toEqual([0, 9, 17])
  expect(tiles).toEqual(dashboardLayout(charts))
  expect(changeTile(tiles, first.id, true, -100, -100)[0]).toMatchObject({ w: 3, h: 4 })
  expect(changeTile(tiles, first.id, false, 100, -10)[0]).toMatchObject({ x: 6, y: 0 })
})

test('width growth uses the remaining columns before dropping a neighbor at the edge', () => {
  const first = { id: uuidv7(), x: 1, y: 2, w: 4, h: 5 }
  const right = { id: uuidv7(), x: 5, y: 2, w: 4, h: 5 }
  const lower = { id: uuidv7(), x: 8, y: 7, w: 4, h: 4 }
  const tiles = [first, right, lower]
  const grow = (dx: number) => changeTile(tiles, first.id, true, dx, 0)
  expect(grow(1)[1]).toEqual({ ...right, x: 6 })
  expect(grow(3).slice(1)).toEqual([{ ...right, x: 8 }, lower])
  expect(grow(4).slice(1)).toEqual([
    { ...right, x: 8, y: 7 },
    { ...lower, y: 12 },
  ])
  expect(grow(0)).toEqual(tiles)
  expect(right.x).toBe(5)
})

test('a horizontal push propagates across staggered neighbors only after closing the gap', () => {
  const first = { id: uuidv7(), x: 0, y: 2, w: 3, h: 4 }
  const middle = { id: uuidv7(), x: 3, y: 2, w: 3, h: 4 }
  const last = { id: uuidv7(), x: 7, y: 0, w: 3, h: 6 }
  const tiles = [last, first, middle]
  const grow = (dx: number) => changeTile(tiles, first.id, true, dx, 0).slice(1)
  expect(grow(1)).toEqual([last, { ...middle, x: 4 }])
  expect(grow(3)).toEqual([
    { ...last, x: 9 },
    { ...middle, x: 6 },
  ])
  expect(grow(4)).toEqual([
    { ...last, x: 9, y: 6 },
    { ...middle, x: 7 },
  ])
})

test('height growth still pushes cards down even with space to the right', () => {
  const top = { id: uuidv7(), x: 0, y: 0, w: 4, h: 4 }
  const bottom = { id: uuidv7(), x: 0, y: 4, w: 4, h: 4 }
  expect(changeTile([top, bottom], top.id, true, 0, 1)[1]).toEqual({ ...bottom, y: 5 })
})

test('invalid layouts, scale ranges and aggregation combinations are rejected', () => {
  const base = chart()
  for (const rect of [
    { x: 9, y: 0, w: 4, h: 5 },
    { x: 0, y: -1, w: 3, h: 6 },
    { x: 1.5, y: 1, w: 6, h: 4 },
  ]) {
    expect(chartLayoutZ.safeParse(rect).success).toBe(false)
  }
  for (const visualisation of ['gauge', 'barGauge']) {
    expect(chartDefZ.safeParse({ ...base, visualisation }).success).toBe(false)
    expect(
      chartDefZ.safeParse({ ...base, visualisation, step: 'all', scale: { min: 5, max: 5 } })
        .success,
    ).toBe(false)
    expect(
      chartDefZ.safeParse({ ...base, visualisation, step: 'all', scale: { min: -5, max: 5 } })
        .success,
    ).toBe(true)
  }
  expect(chartDefZ.safeParse({ ...base, visualisation: 'stat', step: 'all' }).success).toBe(false)
})

test('uptime panels use compact defaults while explicit sizes survive', () => {
  const visualisation = 'statusHistory'
  const charts = [
    chart({ visualisation }),
    chart({ visualisation: 'stateTimeline', groupBy: 'service' }),
    chart({ visualisation, layout: { x: 0, y: 6, w: 12, h: 9 } }),
  ]
  expect(dashboardLayout(charts).map((tile) => tile.h)).toEqual([4, 6, 9])
})
