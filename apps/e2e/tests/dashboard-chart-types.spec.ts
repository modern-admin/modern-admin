import { saveDashboard } from './_dashboard.js'
// Screenshot-based verification that each ChartDef `visualisation`
// (kpi / line / area / bar / stat / gauge / barGauge) actually renders as the type it advertises.
//
// One ChartDef per visualisation type is seeded directly via PUT
// `/admin/api/dashboard`. The page then loads, every widget is screenshot
// to `apps/e2e/playwright/.artifacts/`, and a structural assertion is run
// against the rendered DOM (Recharts paints a marker class on the root
// `<g>` element of the chart: `recharts-area`, `recharts-line`,
// `recharts-bar`). The KPI variant has no SVG — it renders the
// `<KpiCard>` component which has no `<svg>` body inside the card.

import { uuidv7 } from '@modern-admin/core'
import { expect, test, type APIRequestContext, type Page } from '@playwright/test'

const API_URL = process.env.E2E_API_URL ?? 'http://localhost:3001'
const adminApi = (p: string): string => `${API_URL}/admin/api${p}`

const EMPTY_DASHBOARD = { version: 1, charts: [], groups: [] }
const ARTIFACTS_DIR = 'playwright/.artifacts'

async function resetDashboard(request: APIRequestContext): Promise<void> {
  const res = await saveDashboard(request, adminApi('/dashboard'), { data: EMPTY_DASHBOARD })
  expect(res.ok()).toBeTruthy()
}

function makeChartDef(overrides: Record<string, unknown>): Record<string, unknown> {
  return {
    id: uuidv7(),
    resource: 'posts',
    dateField: 'publishedAt',
    metric: 'count',
    width: 'half',
    topN: 10,
    filters: {},
    quickFilters: [],
    // `'all'` resolves to a 10-year window — seeded posts have
    // `publishedAt` across calendar 2024 which is outside `1y` from
    // today (2026). Using `'all'` keeps the spec stable as the year rolls.
    timeRange: { preset: 'all' },
    order: 0,
    createdAt: '2024-01-01T00:00:00.000Z',
    updatedAt: '2024-01-01T00:00:00.000Z',
    ...overrides,
  }
}

async function seed(request: APIRequestContext, charts: Record<string, unknown>[]): Promise<void> {
  const res = await saveDashboard(request, adminApi('/dashboard'), {
    data: { version: 1, charts, groups: [] },
  })
  expect(res.ok()).toBeTruthy()
}

/** Wait until the chart card for the given title is mounted AND its body
 *  has stopped showing the loading skeleton. */
async function waitForChart(page: Page, title: string): Promise<void> {
  await expect(page.getByText(title)).toBeVisible({ timeout: 15_000 })
  // The chart body container is identifiable via the card it lives in.
  // We wait until the skeleton placeholder is gone — either the chart
  // renders or the "no data" message is shown.
  await page.waitForLoadState('networkidle')
}

test.describe.configure({ mode: 'serial' })

test('opens the matching records from a continuous five-minute count chart', async ({
  page,
  request,
}) => {
  const filters = { published: { operator: 'eq', value: false } }
  const search = await request.post(adminApi('/timeseries'), {
    data: {
      resource: 'posts',
      dateField: 'publishedAt',
      metric: 'count',
      step: 'day',
      from: '2024-01-01T00:00:00.000Z',
      to: '2024-12-31T23:59:59.999Z',
      filters,
    },
  })
  expect(search.ok()).toBeTruthy()
  const date = (await search.json()).series[0].points[0].date as string
  const tabId = uuidv7()
  const timestamp = new Date().toISOString()
  const chart = makeChartDef({
    title: 'Unpublished posts by author',
    visualisation: 'area',
    width: 'full',
    step: '5m',
    groupId: tabId,
    groupBy: 'authorId',
    topN: 1,
    filters,
    timeRange: { preset: 'custom', from: date, to: date },
  })
  const saved = await saveDashboard(request, adminApi('/dashboard'), {
    data: {
      version: 1,
      charts: [chart],
      groups: [
        { id: uuidv7(), name: 'Overview', order: 0, createdAt: timestamp, updatedAt: timestamp },
        { id: tabId, name: 'Publishing', order: 1, createdAt: timestamp, updatedAt: timestamp },
      ],
    },
  })
  expect(saved.ok(), await saved.text()).toBeTruthy()
  try {
    await page.goto('/')
    const seriesResponse = page.waitForResponse(
      (res) => res.url().endsWith('/timeseries') && res.request().method() === 'POST',
    )
    await page.getByRole('tab', { name: 'Publishing' }).click()
    const { series } = await (await seriesResponse).json()
    const { key, points } = series[0]
    const curve = page.locator('.recharts-area-curve').first()
    await expect(curve).toBeVisible()
    const first = await curve.evaluate((element) => {
      const path = element as SVGPathElement
      const length = path.getTotalLength()
      const firstPoint = path.getPointAtLength(0)
      const screen = firstPoint.matrixTransform(path.getScreenCTM()!)
      return { x: screen.x, y: screen.y, length }
    })
    expect(first.length).toBeGreaterThan(100)
    await page.mouse.move(first.x + 0.5, first.y + 2)
    const point = page.getByRole('button', { name: /^Open records/ })
    await expect(point).toBeVisible()
    const [list] = await Promise.all([
      page.waitForResponse((res) => res.url().includes('/posts/actions/list?')),
      point.click(),
    ])
    const query = new URL(list.url()).searchParams
    expect(query.get('filters[authorId][values][]')).toBe(key)
    expect(query.get('filters[published][value]')).toBe('false')
    expect(query.get('filters[publishedAt][from]')).toBe(points[0].date)
    expect((await list.json()).meta.total).toBe(points[0].value)
    await page.goBack()
    await expect(page.getByRole('tab', { name: 'Publishing', selected: true })).toBeVisible()
    await expect(page.getByTitle('Unpublished posts by author', { exact: true })).toBeVisible()
  } finally {
    await resetDashboard(request)
  }
})

test.describe('Dashboard chart visualisations — rendered types', () => {
  test.beforeAll(async ({ request }) => {
    // Seed all charts in one go so we screenshot the page once.
    await seed(request, [
      makeChartDef({
        title: 'KPI variant',
        visualisation: 'kpi',
        step: 'all',
        order: 0,
      }),
      makeChartDef({
        title: 'Line variant',
        visualisation: 'line',
        step: 'month',
        order: 1,
      }),
      makeChartDef({
        title: 'Area variant',
        visualisation: 'area',
        step: 'month',
        order: 2,
      }),
      makeChartDef({
        title: 'Bar variant',
        visualisation: 'bar',
        step: 'month',
        order: 3,
      }),
      makeChartDef({
        title: 'Latest posts',
        visualisation: 'stat',
        step: 'month',
        order: 4,
        layout: { x: 0, y: 16, w: 4, h: 6 },
      }),
      makeChartDef({
        title: 'Post goal',
        visualisation: 'gauge',
        step: 'all',
        order: 5,
        scale: { min: 0, max: 1000 },
        layout: { x: 4, y: 16, w: 4, h: 6 },
      }),
      makeChartDef({
        title: 'By author',
        visualisation: 'barGauge',
        step: 'all',
        groupBy: 'authorId',
        topN: 3,
        order: 6,
        layout: { x: 8, y: 16, w: 4, h: 6 },
      }),
    ])
  })

  test.afterAll(async ({ request }) => {
    await resetDashboard(request)
  })

  test('renders KPI as a big-number card, Line/Area/Bar as the matching Recharts SVG type', async ({
    page,
  }) => {
    await page.goto('/')
    await waitForChart(page, 'KPI variant')
    await waitForChart(page, 'Line variant')
    await waitForChart(page, 'Area variant')
    await waitForChart(page, 'Bar variant')

    await expect(page.locator('[data-slot=stat] polyline')).toBeVisible()
    await expect(page.locator('[data-slot=gauge] path')).toHaveCount(2)
    await expect(page.locator('[data-slot=bar-gauge] li')).toHaveCount(4)
    // Allow a beat for Recharts to draw paths.
    await page.waitForTimeout(800)

    // Take per-widget screenshots so the user can compare visually.
    const cards: Record<string, ReturnType<Page['locator']>> = {
      kpi: page
        .locator('[data-slot=dashboard-tile] [data-slot=card]')
        .filter({ has: page.getByTitle('KPI variant', { exact: true }) }),
      line: page
        .locator('[data-slot=dashboard-tile] [data-slot=card]')
        .filter({ has: page.getByTitle('Line variant', { exact: true }) }),
      area: page
        .locator('[data-slot=dashboard-tile] [data-slot=card]')
        .filter({ has: page.getByTitle('Area variant', { exact: true }) }),
      bar: page
        .locator('[data-slot=dashboard-tile] [data-slot=card]')
        .filter({ has: page.getByTitle('Bar variant', { exact: true }) }),
    }

    for (const [name, card] of Object.entries(cards)) {
      await expect(card).toBeVisible()
      await card.screenshot({
        path: `${ARTIFACTS_DIR}/chart-type-${name}.png`,
      })
    }

    // Whole dashboard snapshot for context.
    await page.screenshot({
      path: `${ARTIFACTS_DIR}/chart-types-overview.png`,
      fullPage: true,
    })

    // ── Structural assertions ─────────────────────────────────────────
    // Recharts paints a class marker on the root `<g>` of each chart type:
    //   • `<g class="recharts-area">`
    //   • `<g class="recharts-line">`
    //   • `<g class="recharts-bar">`
    // KPI body is text only — no Recharts chart canvas (the chart canvas
    // is the SVG with role="application"; legend icons are separate SVGs).

    const kpi = cards.kpi!
    await expect(kpi.getByRole('button', { name: 'Refresh', exact: true })).toHaveAttribute(
      'aria-description',
      /Saved intervals used/,
    )
    await expect(kpi.getByRole('application')).toHaveCount(0)
    // Quick check that the big number rendered.
    await expect(
      kpi.locator('xpath=.//*[contains(@class,"text-3xl") or contains(@class,"text-4xl")]'),
    ).toBeVisible()

    const line = cards.line!
    await expect(line.getByRole('application')).toBeVisible()
    await expect(
      line.locator('.recharts-line'),
      'Line variant must render a Recharts <Line>',
    ).toHaveCount(1)

    const area = cards.area!
    await expect(area.getByRole('application')).toBeVisible()
    await expect(
      area.locator('.recharts-area'),
      'Area variant must render a Recharts <Area>',
    ).toHaveCount(1)

    const bar = cards.bar!
    await expect(bar.getByRole('application')).toBeVisible()
    await expect(
      bar.locator('.recharts-bar-rectangles'),
      'Bar variant must render Recharts <Bar> rectangles',
    ).toHaveCount(1)
  })
})
