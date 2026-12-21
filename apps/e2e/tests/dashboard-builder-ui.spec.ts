import { saveDashboard } from './_dashboard.js'
// UI coverage for the dashboard chart builder on `/` (HomePage).
//
// The dashboard is stored GLOBALLY on the server
// (`packages/nest/src/dashboard.controller.ts` keys by `'global'`), so each
// test wipes the blob via the REST endpoint before running. The same hook
// runs in `afterAll` so the suite leaves nothing behind for other specs.
//
// Coverage:
//   • Empty state on a fresh dashboard.
//   • Create a chart through the builder dialog (resource + dateField +
//     metric + visualisation) and reload — the chart must survive (proves
//     the ServerDashboardStore round-trip).
//   • Edit an existing chart through the row "…" dropdown.
//   • Delete a chart through the row "…" dropdown + confirm dialog.
//   • Group lifecycle: create group → existing ungrouped chart joins it
//     (first-group rule), create a second group, switch tabs, delete a
//     group (cascade-removes its charts).
//   • Move a chart between groups through the row "…" dropdown.

import { uuidv7 } from '@modern-admin/core'
import { expect, test, type APIRequestContext, type Page } from '@playwright/test'

const API_URL = process.env.E2E_API_URL ?? 'http://localhost:3001'
const adminApi = (p: string): string => `${API_URL}/admin/api${p}`

const EMPTY_DASHBOARD = { version: 1, charts: [], groups: [] }

/** Wipe the global dashboard blob so each test starts clean. */
async function resetDashboard(request: APIRequestContext): Promise<void> {
  const res = await saveDashboard(request, adminApi('/dashboard'), { data: EMPTY_DASHBOARD })
  expect(res.ok(), 'reset dashboard').toBeTruthy()
}

/**
 * Build a minimal valid `ChartDef` payload for direct seeding via PUT
 * `/admin/api/dashboard`. Keeps every test that doesn't exercise the
 * builder UI short — we don't need to click through 6 selects just to
 * land in the "edit / delete / move" flows.
 */
function makeChartDef(overrides: Partial<Record<string, unknown>> = {}): Record<string, unknown> {
  return {
    id: uuidv7(),
    title: 'Fixture chart',
    resource: 'posts',
    visualisation: 'area',
    dateField: 'publishedAt',
    step: 'day',
    metric: 'count',
    width: 'half',
    topN: 10,
    filters: {},
    quickFilters: [],
    timeRange: { preset: '30d' },
    order: 0,
    createdAt: '2024-01-01T00:00:00.000Z',
    updatedAt: '2024-01-01T00:00:00.000Z',
    ...overrides,
  }
}

function makeGroup(overrides: Partial<Record<string, unknown>> = {}): Record<string, unknown> {
  return {
    id: uuidv7(),
    name: 'Group',
    order: 0,
    createdAt: '2024-01-01T00:00:00.000Z',
    updatedAt: '2024-01-01T00:00:00.000Z',
    ...overrides,
  }
}

async function seedDashboard(
  request: APIRequestContext,
  blob: { charts?: Record<string, unknown>[]; groups?: Record<string, unknown>[] },
): Promise<void> {
  const res = await saveDashboard(request, adminApi('/dashboard'), {
    data: { version: 1, charts: blob.charts ?? [], groups: blob.groups ?? [] },
  })
  expect(res.ok(), 'seed dashboard').toBeTruthy()
}

async function createCustomerWithName(request: APIRequestContext, name: string): Promise<string> {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const response = await request.post(adminApi('/resources/customers/actions/new'), {
    data: { email: `chart-filter-${suffix}@example.com`, name, tier: 'free' },
  })
  expect(response.ok(), 'create chart filter customer').toBeTruthy()
  return String((await response.json()).record.id)
}

async function deleteCustomerSilently(request: APIRequestContext, id: string): Promise<void> {
  try {
    await request.delete(adminApi(`/resources/customers/records/${id}/actions/delete`))
  } catch {
    // A timed-out Playwright test may dispose its request context before cleanup.
  }
}

/** Locate a Radix select trigger by its `id` attribute. */
function selectTriggerById(page: Page, id: string) {
  return page.locator(`#${id}`)
}

/**
 * Click `option` by its accessible name inside the currently-open
 * Radix listbox. Radix renders options as `role="option"` portals at
 * the document root, so a global `getByRole` is the simplest match.
 */
async function pickOption(page: Page, name: RegExp | string): Promise<void> {
  await page.getByRole('option', { name }).first().click()
}

// Serial: each test mutates the global dashboard blob.
test.describe.configure({ mode: 'serial' })

test.describe('Dashboard chart builder — UI', () => {
  test.beforeEach(async ({ request }) => {
    await resetDashboard(request)
  })

  test.afterAll(async ({ request }) => {
    await resetDashboard(request)
  })

  test('shows the empty state when no charts are configured', async ({ page }) => {
    await page.goto('/')
    // Empty card title is rendered inside the Dashboard card.
    await expect(page.getByText('No charts yet')).toBeVisible({ timeout: 15_000 })
    // Action affordances remain accessible.
    await expect(page.getByRole('button', { name: /^Add chart$/ })).toBeVisible()
    await expect(page.getByRole('button', { name: /^Add group$/ })).toBeVisible()
  })

  test('renders group order tooltips outside the scroll-clipped dialog', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: /^Add group$/ }).click()
    await page.setViewportSize({ width: 375, height: 812 })

    const dialog = page.getByRole('dialog')
    const orderTooltipTrigger = dialog.locator('button:has(svg.lucide-info)').first()
    await orderTooltipTrigger.hover()

    const tooltip = page.getByRole('tooltip')
    await expect(tooltip).toBeVisible()
    await expect(tooltip).toHaveText('Lower numbers come first.')
    expect(await tooltip.evaluate((element) => element.closest('[role="dialog"]'))).toBeNull()

    const bounds = await tooltip.boundingBox()
    expect(bounds).not.toBeNull()
    expect(bounds!.x).toBeGreaterThanOrEqual(0)
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(
      await page.evaluate(() => window.innerWidth),
    )
    expect(
      await tooltip.evaluate((element) => {
        const rect = element.getBoundingClientRect()
        const topmost = document.elementFromPoint(
          rect.left + rect.width / 2,
          rect.top + rect.height / 2,
        )
        return topmost === element || element.contains(topmost)
      }),
    ).toBe(true)
  })

  test('creates a KPI chart through the builder and persists across reload', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: /^Add chart$/ }).click()

    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()

    // Pick KPI visualisation.
    await dialog.getByRole('radio', { name: 'KPI', exact: true }).click()
    // Title.
    await dialog.locator('#chart-title').fill('E2E KPI Posts')
    // Resource = posts.
    await selectTriggerById(page, 'chart-resource').click()
    await pickOption(page, /^Posts/)
    // Date field = Published At.
    await selectTriggerById(page, 'chart-datefield').click()
    await pickOption(page, 'Published At')

    await dialog.getByRole('button', { name: /^Save chart$/ }).click()
    await expect(dialog).toBeHidden()

    // The chart card lands in the grid.
    await expect(page.getByText('E2E KPI Posts')).toBeVisible({ timeout: 10_000 })

    // Reload — ServerDashboardStore round-trip must keep the chart visible.
    await page.reload()
    await expect(page.getByText('E2E KPI Posts')).toBeVisible({ timeout: 15_000 })
  })

  test('persists operator-based chart filters', async ({ page, request }) => {
    await page.goto('/')
    await page.getByRole('button', { name: /^Add chart$/ }).click()
    const dialog = page.getByRole('dialog')

    await dialog.locator('#chart-title').fill('Filtered posts')
    await selectTriggerById(page, 'chart-resource').click()
    await pickOption(page, /^Posts/)
    await selectTriggerById(page, 'chart-datefield').click()
    await pickOption(page, 'Published At')
    await dialog.getByRole('tab', { name: 'Filters' }).click()

    await selectTriggerById(page, 'flt-publishedAt').click()
    await pickOption(page, 'Is empty')
    await selectTriggerById(page, 'flt-title').click()
    await pickOption(page, 'Is not empty')

    await dialog.getByRole('button', { name: /^Save chart$/ }).click()
    await expect(dialog).toBeHidden()

    const response = await request.get(adminApi('/dashboard'))
    expect(response.status()).toBe(200)
    const body = (await response.json()) as {
      dashboard: { charts: Array<{ title: string; filters: Record<string, unknown> }> }
    }
    const chart = body.dashboard.charts.find((item) => item.title === 'Filtered posts')
    expect(chart?.filters).toMatchObject({
      publishedAt: { operator: 'empty' },
      title: { operator: 'nempty' },
    })
  })

  test('preserves commas inside chart filter selections', async ({ page, request }) => {
    const name = `Smith, John ${Date.now()}`
    const customerId = await createCustomerWithName(request, name)

    try {
      await page.goto('/')
      await page.getByRole('button', { name: /^Add chart$/ }).click()
      const dialog = page.getByRole('dialog')

      await dialog.locator('#chart-title').fill('Comma-safe filter')
      await selectTriggerById(page, 'chart-resource').click()
      await pickOption(page, /^Customers/)
      await selectTriggerById(page, 'chart-datefield').click()
      await pickOption(page, 'Member since')
      await dialog.getByRole('tab', { name: 'Filters' }).click()

      await selectTriggerById(page, 'flt-name').click()
      await pickOption(page, 'Is one of')
      await dialog.getByRole('checkbox', { name }).click()

      await dialog.getByRole('button', { name: /^Save chart$/ }).click()
      await expect(dialog).toBeHidden()

      const response = await request.get(adminApi('/dashboard'))
      expect(response.status()).toBe(200)
      const body = (await response.json()) as {
        dashboard: { charts: Array<{ title: string; filters: Record<string, unknown> }> }
      }
      const chart = body.dashboard.charts.find((item) => item.title === 'Comma-safe filter')
      expect(chart?.filters.name).toEqual({ operator: 'in', values: [name] })
    } finally {
      await deleteCustomerSilently(request, customerId)
    }
  })

  test('Save is disabled when the date field is cleared', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: /^Add chart$/ }).click()
    const dialog = page.getByRole('dialog')
    const save = dialog.getByRole('button', { name: /^Save chart$/ })

    // Pick "posts" so we know the date-field selector lists `Published At`.
    await selectTriggerById(page, 'chart-resource').click()
    await pickOption(page, /^Posts/)
    // Auto-fill from `dateProps[0]?.path` leaves the date field populated;
    // Save is enabled.
    await expect(save).toBeEnabled()

    // Clear the date field via the placeholder option.
    await selectTriggerById(page, 'chart-datefield').click()
    await pickOption(page, 'Select field…')
    await expect(save).toBeDisabled()
  })

  test('edits a chart title through the row dropdown menu', async ({ page, request }) => {
    await seedDashboard(request, {
      charts: [makeChartDef({ title: 'Original Title' })],
    })

    await page.goto('/')
    await expect(page.getByText('Original Title')).toBeVisible({ timeout: 15_000 })

    // Open the row "…" menu and click "Edit chart".
    await page.getByRole('button', { name: 'Open menu' }).first().click()
    await page.getByRole('menuitem', { name: /Edit chart/i }).click()

    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()

    // Builder is pre-populated.
    const titleInput = dialog.locator('#chart-title')
    await expect(titleInput).toHaveValue('Original Title')

    await titleInput.fill('Renamed Title')
    await dialog.getByRole('button', { name: /^Save chart$/ }).click()
    await expect(dialog).toBeHidden()

    await expect(page.getByText('Renamed Title')).toBeVisible({ timeout: 10_000 })
    await expect(page.getByText('Original Title')).toHaveCount(0)
  })

  test('deletes a chart through the row dropdown with confirmation', async ({ page, request }) => {
    await seedDashboard(request, {
      charts: [makeChartDef({ title: 'Doomed Chart' })],
    })

    await page.goto('/')
    await expect(page.getByText('Doomed Chart')).toBeVisible({ timeout: 15_000 })

    await page.getByRole('button', { name: 'Open menu' }).first().click()
    await page.getByRole('menuitem', { name: /Remove chart/i }).click()

    // Confirmation dialog is an alertdialog. Scope the "Delete" button to it.
    const confirm = page.getByRole('alertdialog')
    await expect(confirm).toBeVisible()
    await confirm.getByRole('button', { name: /^Delete$/ }).click()
    await expect(confirm).toBeHidden()

    await expect(page.getByText('Doomed Chart')).toHaveCount(0)
    await expect(page.getByText('No charts yet')).toBeVisible()
  })

  test('scrolls dashboard group tabs in a single row on mobile', async ({ page, request }) => {
    await page.setViewportSize({ width: 375, height: 812 })
    await seedDashboard(request, {
      groups: ['Payments', 'Active customers', 'Generation history'].map((name, order) =>
        makeGroup({ name, order }),
      ),
    })

    await page.goto('/')
    const tablist = page.getByRole('tablist')
    const tabs = tablist.getByRole('tab')
    await expect(tabs).toHaveCount(3)
    expect(
      await tabs.evaluateAll(
        (items) => new Set(items.map((item) => item.getBoundingClientRect().top)).size,
      ),
    ).toBe(1)
    expect(await tablist.evaluate((list) => list.scrollWidth > list.clientWidth)).toBe(true)
    await expect(tabs.last()).not.toBeInViewport({ ratio: 0.95 })

    await tablist.hover()
    await page.mouse.wheel(600, 0)
    await expect(tabs.last()).toBeInViewport({ ratio: 0.95 })
    await tabs.last().click()
    await expect(tabs.last()).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByRole('button', { name: 'Remove group' })).toBeInViewport({ ratio: 1 })

    await page.reload()
    await expect(tabs.last()).toHaveAttribute('aria-selected', 'true')
    await expect(tabs.last()).toBeInViewport({ ratio: 0.95 })
  })

  test('group lifecycle: create, switch tabs, delete with cascade', async ({ page, request }) => {
    // Seed one ungrouped chart — the first-group rule will adopt it.
    await seedDashboard(request, {
      charts: [makeChartDef({ title: 'Roaming Chart' })],
    })

    await page.goto('/')
    await expect(page.getByText('Roaming Chart')).toBeVisible({ timeout: 15_000 })

    // Add a first group "Sales" → tab strip appears, chart joins it.
    await page.getByRole('button', { name: /^Add group$/ }).click()
    const groupDialog = page.getByRole('dialog')
    await groupDialog.locator('#group-name').fill('Sales')
    await groupDialog.getByRole('button', { name: /^Save group$/ }).click()
    await expect(groupDialog).toBeHidden()

    const tablist = page.getByRole('tablist')
    await expect(tablist.getByRole('tab', { name: 'Sales' })).toBeVisible()
    await expect(page.getByText('Roaming Chart')).toBeVisible()

    // Add a second group "Ops".
    await page.getByRole('button', { name: /^Add group$/ }).click()
    const groupDialog2 = page.getByRole('dialog')
    await groupDialog2.locator('#group-name').fill('Ops')
    await groupDialog2.getByRole('button', { name: /^Save group$/ }).click()
    await expect(groupDialog2).toBeHidden()
    await expect(tablist.getByRole('tab', { name: 'Ops' })).toBeVisible()

    // Switching to "Ops" — Roaming Chart belongs to Sales, not Ops.
    await tablist.getByRole('tab', { name: 'Ops' }).click()
    await expect(page.getByText('Roaming Chart')).toHaveCount(0)
    await expect(page.getByText('No charts yet')).toBeVisible()

    // Delete the (empty) Ops group — confirm cascade dialog appears.
    await page.getByRole('button', { name: 'Remove group', exact: true }).click()
    const confirm = page.getByRole('alertdialog')
    await expect(confirm).toBeVisible()
    await confirm.getByRole('button', { name: /^Delete$/ }).click()
    await expect(confirm).toBeHidden()

    // Ops tab gone, Sales remains, Roaming Chart visible again.
    await expect(tablist.getByRole('tab', { name: 'Ops' })).toHaveCount(0)
    await expect(tablist.getByRole('tab', { name: 'Sales' })).toBeVisible()
    await expect(page.getByText('Roaming Chart')).toBeVisible()
  })

  test('moves the grabbed tile with the pointer and animates a displaced neighbor', async ({
    page,
    request,
  }) => {
    await seedDashboard(request, {
      charts: [
        makeChartDef({ title: 'First chart', visualisation: 'kpi', step: 'all' }),
        makeChartDef({ title: 'Second chart', visualisation: 'kpi', step: 'all', order: 1 }),
      ],
    })
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.goto('/')
    await page.getByRole('button', { name: 'Edit layout' }).click()
    const grid = page.locator('[data-slot=dashboard-grid]')
    const cell = (await grid.boundingBox())!.width / 12
    const moving = grid.locator('[data-dragging=true]')
    const first = page.getByRole('button', { name: 'Move First chart' })
    const second = page.getByRole('button', { name: 'Move Second chart' })
    const secondTile = grid.locator('[data-slot=dashboard-tile]').filter({ has: second })
    await secondTile.evaluate((tile) => {
      tile.addEventListener('transitionrun', (event) => {
        if (
          event instanceof TransitionEvent &&
          event.target === tile &&
          event.propertyName === 'transform'
        ) {
          tile.setAttribute('data-position-transition', '')
        }
      })
    })

    const initial = (await first.boundingBox())!
    const pointer = { x: initial.x + 24, y: initial.y + 20 }
    await page.mouse.move(pointer.x, pointer.y)
    await page.mouse.down()
    const destination = grid.locator('[data-slot=dashboard-drop-target]')
    const snappedStart = (await destination.boundingBox())!.x
    await page.mouse.move(pointer.x + cell * 0.3, pointer.y)
    await expect.poll(async () => (await first.boundingBox())!.x).toBeGreaterThan(initial.x + 5)
    expect((await destination.boundingBox())!.x).toBeCloseTo(snappedStart, 0)

    await page.mouse.move(pointer.x + cell * 5.7, pointer.y, { steps: 5 })
    await expect(secondTile).toHaveAttribute('data-position-transition', '')
    await expect(moving).toHaveCount(1)
    await expect
      .poll(async () => (await destination.boundingBox())!.x)
      .toBeGreaterThan(snappedStart + cell * 5.9)
    await page.mouse.up()
    await expect(destination).toHaveCount(0)
    await expect
      .poll(async () => (await first.boundingBox())!.x)
      .toBeGreaterThan(initial.x + cell * 5.9)
    await expect.poll(async () => (await second.boundingBox())!.x).toBeCloseTo(initial.x, 0)

    await page.emulateMedia({ reducedMotion: 'reduce' })
    await expect(secondTile).toHaveCSS('transition-property', 'none')
    const dropped = (await first.boundingBox())!
    await page.mouse.move(dropped.x + 24, dropped.y + 20)
    await page.mouse.down()
    // A one-pixel wobble across the midpoint must not displace the neighbor.
    const beforeWobble = (await destination.boundingBox())!.x
    await page.mouse.move(dropped.x + 24 - cell / 2 - 1, dropped.y + 20)
    await expect.poll(async () => (await first.boundingBox())!.x).toBeLessThan(dropped.x - cell / 2)
    expect((await destination.boundingBox())!.x).toBeCloseTo(beforeWobble, 0)
    await page.mouse.move(pointer.x, pointer.y, { steps: 5 })
    await expect.poll(async () => (await first.boundingBox())!.x).toBeCloseTo(initial.x, 0)
    await page.keyboard.press('Escape')
    await page.mouse.up()
    await expect(destination).toHaveCount(0)
    await expect.poll(async () => (await first.boundingBox())!.x).toBeCloseTo(dropped.x, 0)
  })

  test('settles diagonally from the release point without jumping toward the grid origin', async ({
    page,
    request,
  }) => {
    await seedDashboard(request, {
      charts: [makeChartDef({ title: 'Drag', layout: { x: 1, y: 1, w: 4, h: 4 } })],
    })
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.goto('/')
    await page.getByRole('button', { name: 'Edit layout' }).click()
    const tile = page.locator('[data-slot=dashboard-tile]')
    const initial = (await tile.boundingBox())!
    const column = initial.width / 4
    const row = initial.height / 4
    const x = initial.x + 24
    const y = initial.y + 24
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + 1.75 * column, y + 1.75 * row)
    await expect
      .poll(async () => (await tile.boundingBox())!.x)
      .toBeGreaterThan(initial.x + 1.7 * column)

    // Measure against the grid so scrolling cannot mask a one-frame reversal.
    const trace = await tile.evaluateHandle((element) => {
      const points: { x: number; y: number }[] = []
      function sample() {
        const grid = element.parentElement!.getBoundingClientRect()
        const rect = element.getBoundingClientRect()
        points.push({ x: rect.x - grid.x, y: rect.y - grid.y })
      }
      sample()
      const finished = new Promise<void>((resolve) => {
        element.addEventListener(
          'pointerup',
          () => {
            function frame() {
              sample()
              if (element.getAnimations().length) requestAnimationFrame(frame)
              else resolve()
            }
            requestAnimationFrame(frame)
          },
          { once: true },
        )
      })
      return { points, finished }
    })
    await page.mouse.up()
    const points = await trace.evaluate(async ({ points, finished }) => {
      await finished
      return points
    })
    for (let i = 1; i < points.length; i++) {
      expect(points[i]!.x).toBeGreaterThanOrEqual(points[i - 1]!.x - 0.5)
      expect(points[i]!.y).toBeGreaterThanOrEqual(points[i - 1]!.y - 0.5)
    }
    expect(points.at(-1)!.x).toBeCloseTo(3 * column, 0)
    expect(points.at(-1)!.y).toBeCloseTo(3 * row, 0)
  })

  test('resizing pushes the neighbor right until it runs out of columns', async ({
    page,
    request,
  }) => {
    await seedDashboard(request, {
      charts: [
        makeChartDef({ title: 'Growing', layout: { x: 0, y: 0, w: 4, h: 4 } }),
        makeChartDef({ title: 'Neighbor', order: 1, layout: { x: 4, y: 0, w: 4, h: 4 } }),
      ],
    })
    await page.goto('/')
    await page.getByRole('button', { name: 'Edit layout' }).click()
    const grid = page.locator('[data-slot=dashboard-grid]')
    const column = (await grid.boundingBox())!.width / 12
    const resize = page.getByRole('button', { name: 'Resize Growing' })
    const neighbor = grid.locator('[data-slot=dashboard-tile]').filter({ hasText: 'Neighbor' })
    const position = () =>
      neighbor.evaluate((tile) => {
        const bounds = tile.getBoundingClientRect()
        const grid = tile.parentElement!.getBoundingClientRect()
        return [Math.round(bounds.x - grid.x), Math.round(bounds.y - grid.y)]
      })
    await resize.scrollIntoViewIfNeeded()
    const grip = (await resize.boundingBox())!
    const grow = (steps: number) => page.mouse.move(grip.x + 12 + column * steps, grip.y + 12)
    await grow(0)
    await page.mouse.down()
    await grow(2)
    await expect.poll(position).toEqual([Math.round(6 * column), 0])
    await grow(4)
    await expect.poll(position).toEqual([Math.round(8 * column), 0])
    await grow(5)
    await expect.poll(position).toEqual([Math.round(8 * column), 4 * 56])
    await grow(4)
    await expect.poll(position).toEqual([Math.round(8 * column), 0])
    await page.mouse.up()
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Edit layout' })).toBeVisible()
    const { dashboard } = await (await request.get(adminApi('/dashboard'))).json()
    expect(dashboard.charts[1].layout).toEqual({ x: 8, y: 0, w: 4, h: 4 })
  })

  test('snaps drag and resize, cancels drafts and saves just the active group', async ({
    page,
    request,
  }) => {
    const current = uuidv7()
    const other = uuidv7()
    await seedDashboard(request, {
      groups: [
        makeGroup({ id: current, name: 'Sales' }),
        makeGroup({ id: other, name: 'Support', order: 1 }),
      ],
      charts: [
        makeChartDef({ title: 'Sales A', groupId: current }),
        makeChartDef({ title: 'Sales B', groupId: current }),
        makeChartDef({ title: 'Support C', groupId: other }),
      ],
    })
    await page.goto('/')
    const edit = page.getByRole('button', { name: 'Edit layout' })
    await edit.click()
    const resize = page.getByRole('button', { name: 'Resize Sales A' })
    await resize.press('ArrowDown')
    await expect(page.getByText('6 × 9')).toBeVisible()
    await page.getByRole('button', { name: 'Cancel', exact: true }).click()
    await edit.click()
    await expect(page.getByText('6 × 8')).toHaveCount(2)
    const grid = page.locator('[data-slot=dashboard-grid]')
    const cell = (await grid.boundingBox())!.width / 12
    const a = page.getByRole('button', { name: 'Move Sales A' })
    const b = page.getByRole('button', { name: 'Move Sales B' })
    const oldAX = (await a.boundingBox())!.x
    const oldBX = (await b.boundingBox())!.x
    await b.dragTo(a)
    await expect.poll(async () => (await b.boundingBox())!.x).toBeCloseTo(oldAX, 0)
    await expect.poll(async () => (await a.boundingBox())!.x).toBeCloseTo(oldBX, 0)
    await resize.scrollIntoViewIfNeeded()
    const grip = (await resize.boundingBox())!
    await page.mouse.move(grip.x + 12, grip.y + 12)
    await page.mouse.down()
    await page.mouse.move(grip.x + 12 - cell * 2.1, grip.y + 12 - 60, { steps: 10 })
    await page.mouse.up()
    await expect(page.getByText('4 × 7')).toBeVisible()
    await grid.screenshot({ path: 'playwright/.artifacts/dashboard-edit.png' })
    await page.route('**/admin/api/dashboard', (route) => route.fulfill({ json: { ok: false } }), {
      times: 1,
    })
    const save = page.getByRole('button', { name: 'Save', exact: true })
    await save.click()
    await expect(page.getByText(/Could not save the layout/)).toBeVisible()
    await save.click()
    await expect(edit).toBeVisible()
    const { dashboard } = await (await request.get(adminApi('/dashboard'))).json()
    expect(dashboard.charts[0].layout).toEqual({ x: 6, y: 0, w: 4, h: 7 })
    expect(dashboard.charts[1].layout).toEqual({ x: 0, y: 0, w: 6, h: 8 })
    expect(dashboard.charts[2].layout).toBeUndefined()
    await page.reload()
    await expect(grid.locator('[data-slot=card-title]').first()).toHaveText('Sales B')
    await page.setViewportSize({ width: 375, height: 812 })
    await expect
      .poll(
        async () => (await grid.locator('[data-slot=dashboard-tile]').first().boundingBox())!.width,
      )
      .toBeGreaterThan(300)
    await expect(grid.locator('[data-slot=card-title]').last()).toHaveText('Sales A')
  })

  test('validates gauge limits and saves the chosen scale in the builder', async ({
    page,
    request,
  }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Add chart' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.locator('#chart-order')).toHaveCount(0)
    await dialog.getByRole('radio', { name: 'Gauge', exact: true }).click()
    await dialog.locator('#chart-title').fill('Post target')
    await selectTriggerById(page, 'chart-resource').click()
    await pickOption(page, /^Posts/)
    await selectTriggerById(page, 'chart-datefield').click()
    await pickOption(page, 'Published At')
    await dialog.locator('#chart-max').fill('0')
    await dialog.getByRole('button', { name: 'Save chart' }).click()
    await expect(dialog.getByRole('alert')).toBeVisible()
    await dialog.locator('#chart-max').fill('500')
    await dialog.getByRole('button', { name: 'Save chart' }).click()
    await expect(page.getByText('Post target')).toBeVisible()
    const { dashboard } = await (await request.get(adminApi('/dashboard'))).json()
    expect(dashboard.charts[0]).toMatchObject({
      visualisation: 'gauge',
      step: 'all',
      scale: { min: 0, max: 500 },
    })
  })

  test('moves a chart between groups through the row dropdown', async ({ page, request }) => {
    const alpha = uuidv7()
    const beta = uuidv7()
    await seedDashboard(request, {
      charts: [makeChartDef({ title: 'Movable Chart', groupId: alpha })],
      groups: [
        makeGroup({ id: alpha, name: 'Alpha', order: 0 }),
        makeGroup({ id: beta, name: 'Beta', order: 1 }),
      ],
    })

    await page.goto('/')
    const tablist = page.getByRole('tablist')
    await expect(tablist.getByRole('tab', { name: 'Alpha' })).toBeVisible({ timeout: 15_000 })
    await expect(page.getByText('Movable Chart')).toBeVisible()

    // Open the row menu → Move.
    await page.getByRole('button', { name: 'Open menu' }).first().click()
    await page.getByRole('menuitem', { name: /Move to group/i }).click()

    const moveDialog = page.getByRole('dialog')
    await expect(moveDialog).toBeVisible()
    // Switch the target group to Beta.
    await selectTriggerById(page, 'move-group').click()
    await pickOption(page, 'Beta')
    await moveDialog.getByRole('button', { name: /^Move to group$/ }).click()
    await expect(moveDialog).toBeHidden()

    // Chart no longer in Alpha tab.
    await expect(page.getByText('Movable Chart')).toHaveCount(0)
    // Beta tab shows it.
    await tablist.getByRole('tab', { name: 'Beta' }).click()
    await expect(page.getByText('Movable Chart')).toBeVisible()
  })
  test('configures a monitoring timeline, validates thresholds and refreshes the rolling window', async ({
    page,
    request,
  }) => {
    const windows: number[] = []
    await page.route('**/admin/api/timeseries', (route) => {
      const q = route.request().postDataJSON()
      windows.push(Date.parse(q.to))
      const date = new Date(Math.floor(Date.parse(q.to) / 1000) * 1000).toISOString()
      return route.fulfill({
        json: { supported: true, series: [{ key: '__total__', points: [{ date, value: 1 }] }] },
      })
    })
    await page.goto('/')
    await page.getByRole('button', { name: 'Add chart' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByRole('radio', { name: 'State timeline' }).click()
    await dialog.locator('#chart-title').fill('Probe readings')
    await dialog.locator('#chart-resource').click()
    await pickOption(page, /^Posts/)
    await dialog.locator('#chart-datefield').click()
    await pickOption(page, 'Published At')
    await dialog.locator('#chart-metric').click()
    await pickOption(page, 'Last')
    await dialog.locator('#chart-field').click()
    await pickOption(page, /^Published$/)
    await dialog.getByRole('radio', { name: '1 min', exact: true }).click()
    await expect(dialog.locator('#chart-step')).toHaveText('Second')
    await dialog.locator('#chart-refresh').click()
    await pickOption(page, /^5/)
    await dialog.getByRole('tab', { name: 'Display' }).click()
    await dialog.getByRole('button', { name: 'Add threshold' }).click()
    await dialog.getByRole('spinbutton', { name: 'Color thresholds' }).last().fill('1')
    const save = dialog.getByRole('button', { name: 'Save chart' })
    await save.click()
    await expect(dialog.getByRole('alert')).toBeVisible()
    await dialog.getByRole('spinbutton', { name: 'Color thresholds' }).last().fill('2')
    await save.click()
    await expect(page.locator('[data-slot=stateTimeline]')).toBeVisible()
    const { dashboard } = await (await request.get(adminApi('/dashboard'))).json()
    expect(dashboard.charts[0]).toMatchObject({
      metric: 'last',
      field: 'published',
      step: 'second',
      timeRange: { preset: '1m' },
      refreshSeconds: 5,
      thresholds: { steps: [{ from: 1 }, { from: 2 }] },
    })
    await expect.poll(() => windows.at(-1)! - windows[0]!, { timeout: 10000 }).toBeGreaterThan(4000)
  })
  test('renders gaps, state durations and heatmap on mobile and desktop', async ({
    page,
    request,
  }) => {
    const kinds = ['statusHistory', 'stateTimeline', 'heatmap']
    await seedDashboard(request, {
      charts: kinds.map((visualisation, order) =>
        makeChartDef({
          visualisation,
          order,
          title: visualisation,
          step: 'minute',
          timeRange: { preset: '15m' },
          field: 'published',
          metric: 'last',
        }),
      ),
    })
    await page.route('**/admin/api/timeseries', (route) => {
      const start = Math.floor(Date.parse(route.request().postDataJSON().from) / 60000) * 60000
      const points = Array.from({ length: 15 }, (_, i) => ({
        date: new Date(start + i * 60000).toISOString(),
        value: i < 6 ? 1 : 0,
      })).filter((_, i) => i !== 4)
      return route.fulfill({ json: { supported: true, series: [{ key: '__total__', points }] } })
    })
    await page.goto('/')
    for (const width of [1280, 375]) {
      await page.setViewportSize({ width, height: 820 })
      for (const kind of kinds) await expect(page.locator('[data-slot=' + kind + ']')).toBeVisible()
      const history = page.locator('[data-slot=statusHistory]')
      const beat = history.locator('[data-slot=heartbeat]').first()
      const box = await beat.boundingBox()
      expect(box!.height).toBe(24)
      expect(box!.width).toBeLessThanOrEqual(10)
      await expect(beat).toHaveCSS('background-color', 'rgb(75, 216, 137)')
      await history.getByRole('img').first().focus()
      await expect(page.getByRole('tooltip')).toContainText('Up')
      await page.keyboard.press('ArrowRight')
      await expect(history.getByRole('img').nth(1)).toBeFocused()
      await page.keyboard.press('Escape')
      await expect(page.getByRole('tooltip')).toHaveCount(0)
      const timeline = page.locator('[data-slot=stateTimeline]').getByRole('img')
      await expect(timeline.first()).toHaveCSS('background-color', 'rgb(75, 216, 137)')
      await expect(timeline.nth(1)).toHaveAccessibleName(/No data/)
      await expect(timeline.nth(3)).toHaveCSS('background-color', 'rgb(240, 101, 104)')
      expect(await timeline.count()).toBeLessThan(
        await page.locator('[data-slot=statusHistory]').getByRole('img').count(),
      )
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      )
    }
  })
})
