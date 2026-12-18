import { expect, test, type APIRequestContext } from '@playwright/test'
import { uuidv7 } from '@modern-admin/core'
import postgres from 'postgres'

const api = 'http://localhost:3001/admin/api/resources/customers'
const bulk = 'http://localhost:3001/admin/api/data-transfer/customers/bulk-edit'
type Customer = { id: string; params: { name: string; phone: string } }

async function create(request: APIRequestContext, name: string) {
  const response = await request.post(`${api}/actions/new`, {
    data: { name, email: `${uuidv7()}@example.test`, phone: 'original' },
  })
  expect(response.ok()).toBe(true)
  return (await response.json()).record as Customer
}

async function current(request: APIRequestContext, id: string) {
  const response = await request.get(`${api}/records/${id}/actions/show`)
  expect(response.ok()).toBe(true)
  return (await response.json()).record as Customer
}

test('previews selected IDs within filters on a resource with more than 5,000 matches', async ({
  request,
}) => {
  const rawDatabaseUrl = process.env.DATABASE_URL
  if (!rawDatabaseUrl) throw new Error('Bulk edit regression requires DATABASE_URL')
  const databaseUrl = new URL(rawDatabaseUrl)
  databaseUrl.searchParams.delete('schema')
  const sql = postgres(databaseUrl.toString(), { max: 1 })
  const prefix = `bulk-limit-${uuidv7()}`
  const ids = Array.from({ length: 5_002 }, () => uuidv7())
  try {
    await sql`
      insert into customer (id, name, email)
      select id, ${prefix}, id || '@example.test'
      from jsonb_array_elements_text(${sql.json(ids)}) as id
    `
    const preview = await request.post(`${bulk}/preview`, {
      data: {
        selection: { mode: 'selected', ids: [ids[0], ids[1]] },
        filters: {
          name: { operator: 'eq', value: prefix },
          id: { operator: 'neq', value: ids[1] },
        },
        changes: { phone: '+15555550199' },
      },
    })
    expect(preview.ok(), await preview.text()).toBe(true)
    expect(await preview.json()).toMatchObject({
      matched: 1,
      total: 1,
      samples: [{ id: ids[0] }],
    })
    const all = await request.post(`${bulk}/preview`, {
      data: {
        selection: { mode: 'all', excludeIds: [] },
        filters: { name: { operator: 'eq', value: prefix } },
        changes: { phone: '+15555550199' },
      },
    })
    expect(all.status()).toBe(400)
    expect(await all.json()).toMatchObject({ code: 'bulkEdit:limit' })
  } finally {
    try {
      await sql`delete from customer where name = ${prefix}`
    } finally {
      await sql.end()
    }
  }
})

test('bulk edit preserves exclusions, a fixed preview, and concurrent edits', async ({
  page,
  request,
}) => {
  const prefix = `bulk-${uuidv7()}`
  const records: Customer[] = []
  try {
    for (const suffix of ['A', 'B', 'C']) records.push(await create(request, `${prefix} ${suffix}`))
    await page.goto(
      `/resources/customers?filters[name][operator]=sw&filters[name][value]=${prefix}&sortBy=name&direction=asc&perPage=2`,
    )
    const selected = page
      .getByRole('row')
      .filter({ hasText: `${prefix} A` })
      .getByRole('checkbox', { name: 'Select row' })
    await selected.click()
    await page.getByRole('button', { name: 'Select all matching records' }).click()
    await selected.click()
    await expect(page.getByText('All matching records · 1 excluded')).toBeVisible()

    await page.setViewportSize({ width: 375, height: 812 })
    await page.getByRole('button', { name: 'Bulk edit', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'Bulk edit' })
    await expect(dialog).toBeVisible()
    expect((await dialog.boundingBox())!.width).toBeLessThanOrEqual(375)
    await dialog.getByRole('combobox', { name: 'Add field' }).click()
    await page.getByRole('option', { name: 'Phone', exact: true }).click()
    await dialog.getByLabel('Phone', { exact: true }).fill('+15555550199')
    await dialog.getByRole('button', { name: 'Preview changes' }).click()
    await expect(dialog.getByRole('status')).toContainText('To update: 2')
    expect((await current(request, records[1]!.id)).params.phone).toBe('original')

    records.push(await create(request, `${prefix} D`))
    expect(
      (
        await request.patch(`${api}/records/${records[2]!.id}/actions/edit`, {
          data: { phone: 'concurrent' },
        })
      ).ok(),
    ).toBe(true)

    const started = page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' && /\/bulk-edit\/jobs\/[^/]+$/.test(response.url()),
    )
    await dialog.getByRole('button', { name: 'Apply changes (2)' }).click()
    const queued = await started
    expect(queued.ok()).toBe(true)
    const { id } = (await queued.json()) as { id: string }
    await dialog.getByRole('button', { name: 'Close', exact: true }).first().click()
    await page.reload()
    await page.getByRole('button', { name: 'Bulk edit', exact: true }).click()
    await expect(
      dialog
        .getByRole('listitem')
        .first()
        .getByText('Processed: 2/2 · Updated: 1 · Conflicts: 1 · Errors: 0'),
    ).toBeVisible({ timeout: 15_000 })
    expect((await current(request, records[0]!.id)).params.phone).toBe('original')
    expect((await current(request, records[1]!.id)).params.phone).toBe('+15555550199')
    expect((await current(request, records[2]!.id)).params.phone).toBe('concurrent')
    expect((await current(request, records[3]!.id)).params.phone).toBe('original')

    const report = await (await request.get(`${bulk}/jobs/${id}/report`)).json()
    expect(report.rows).toEqual(
      [
        { id: records[1]!.id, outcome: 'updated' },
        { id: records[2]!.id, outcome: 'conflict' },
      ].sort((a, b) => a.id.localeCompare(b.id)),
    )
  } finally {
    for (const record of records) await request.delete(`${api}/records/${record.id}/actions/delete`)
  }
})
