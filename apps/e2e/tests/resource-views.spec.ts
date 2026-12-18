import { expect, test, type APIRequestContext } from '@playwright/test'
import { uuidv7 } from '@modern-admin/core'

const api = `${process.env.RECORD_VIEWS_E2E_API_URL ?? 'http://localhost:3001'}/admin/api/resources`
type Row = { id: string; params: Record<string, unknown> }

test.use({ timezoneId: 'America/New_York' })

async function create(request: APIRequestContext, resource: string, data: Record<string, unknown>) {
  const response = await request.post(`${api}/${resource}/actions/new`, { data })
  expect(response.ok()).toBe(true)
  return (await response.json()).record as Row
}

function remove(request: APIRequestContext, resource: string, id: string) {
  return request.delete(`${api}/${resource}/records/${id}/actions/delete`)
}

test('Kanban keeps filters and moves a card using both the menu and drag and drop', async ({
  page,
  request,
}) => {
  const prefix = `board-${uuidv7()}`
  const email = `${prefix}@example.test`
  const customer = await create(request, 'customers', { name: prefix, email, tier: 'free' })
  try {
    await page.goto(
      `/resources/customers?filters[email][operator]=eq&filters[email][value]=${email}`,
    )
    const kanban = page.getByRole('radio', { name: 'Kanban', exact: true })
    await kanban.click()
    const free = page.getByRole('list', { name: /^free$/i })
    const pro = page.getByRole('list', { name: /^pro$/i })
    const enterprise = page.getByRole('list', { name: /^enterprise$/i })
    await expect(free.getByRole('link')).toHaveCount(1)
    await expect(free.getByRole('link')).toHaveText(prefix)
    await expect(free.getByText(email, { exact: true })).toBeVisible()
    await expect(pro.getByRole('link')).toHaveCount(0)
    await page.setViewportSize({ width: 375, height: 812 })
    const board = page.getByRole('region', { name: 'Kanban' })
    expect(await board.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true)
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true)
    await page.setViewportSize({ width: 1280, height: 800 })

    await free.getByRole('button', { name: /^Move / }).click()
    await page.getByRole('menuitem', { name: /^pro$/i }).click()
    await expect(pro.getByRole('link')).toHaveCount(1)
    await pro.getByRole('listitem').dragTo(enterprise)
    await expect(enterprise.getByRole('link')).toHaveCount(1)
    await page.reload()
    await expect(kanban).toBeChecked()
    await expect(enterprise.getByRole('link')).toHaveCount(1)
    await enterprise.getByRole('link').click()
    await expect(page).toHaveURL(new RegExp(`/resources/customers/${customer.id}$`))
  } finally {
    await remove(request, 'customers', customer.id)
  }
})

test('Calendar intersects the month with a filter on the same field and keeps the month in the URL', async ({
  page,
  request,
}) => {
  const prefix = `calendar-${uuidv7()}`
  const customer = await create(request, 'customers', {
    name: prefix,
    email: `${prefix}@example.test`,
  })
  const posts: Row[] = []
  try {
    for (const [label, publishedAt] of [
      ['previous-month', '2026-03-01T04:30:00Z'],
      ['filtered', '2026-03-01T05:10:00Z'],
      ['visible', '2026-03-01T06:00:00Z'],
      ['next-month', '2026-04-01T04:00:00Z'],
    ]) {
      posts.push(
        await create(request, 'posts', {
          title: `${prefix} ${label}`,
          authorId: customer.id,
          publishedAt,
        }),
      )
    }
    const filters = {
      'filters[title][operator]': 'sw',
      'filters[title][value]': prefix,
      'filters[publishedAt][operator]': 'gt',
      'filters[publishedAt][value]': '2026-03-01T05:30:00Z',
    }
    const response = await request.get(
      `${api}/posts/actions/list?${new URLSearchParams({
        ...filters,
        presentation: 'calendar',
        'calendarWindow[from]': '2026-03-01T05:00:00.000Z',
        'calendarWindow[until]': '2026-04-01T04:00:00.000Z',
      })}`,
    )
    expect(response.ok()).toBe(true)
    const result = (await response.json()) as { records: Row[] }
    expect(result.records.map(({ id }) => id)).toEqual([posts[2]!.id])

    await page.setViewportSize({ width: 375, height: 812 })
    await page.goto(
      `/resources/posts?${new URLSearchParams({
        ...filters,
        presentation: 'calendar',
        month: '2026-03',
      })}`,
    )
    await expect(page.getByRole('heading', { name: 'March 2026' })).toBeVisible()
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true)
    await page.getByRole('button', { name: /March 1, 2026, records: 1/ }).click()
    await expect(page.getByRole('link', { name: `${prefix} visible` })).toBeVisible()
    await page.getByRole('button', { name: 'Next month' }).click()
    await page.reload()
    await expect(page.getByRole('heading', { name: 'April 2026' })).toBeVisible()
    await expect(page.getByRole('link', { name: `${prefix} next-month` })).toBeVisible()
  } finally {
    for (const post of posts) await remove(request, 'posts', post.id)
    await remove(request, 'customers', customer.id)
  }
})
