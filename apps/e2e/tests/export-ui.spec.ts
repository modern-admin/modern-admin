import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'

async function openExportDialog(page: Page) {
  await page
    .getByRole('button', { name: /^export$/i })
    .first()
    .click()
  const dialog = page.getByRole('dialog', { name: /export records/i })
  await expect(dialog).toBeVisible()
  return dialog
}

test.describe('Background export', () => {
  test('CSV starts with the header and contains matching records', async ({ page }) => {
    await page.goto('/resources/customers')
    const dialog = await openExportDialog(page)
    await dialog.getByRole('button', { name: 'CSV', exact: true }).click()
    const download = dialog.getByRole('button', { name: 'Download CSV' }).first()
    await expect(download).toBeVisible({ timeout: 15_000 })
    const downloaded = page.waitForEvent('download')
    await download.click()
    const file = await downloaded
    expect(file.suggestedFilename()).toMatch(/^customers-\d{8}-\d{6}\.csv$/)
    const body = await readFile((await file.path())!, 'utf8')
    const [header, ...lines] = body.split(/\r?\n/)
    expect(header).toMatch(/(?:^|,)name(?:,|$)/)
    expect(lines.length).toBeGreaterThan(0)
  })

  test('JSON completes after the dialog closes and the list reloads', async ({ page }) => {
    await page.goto('/resources/customers?filters[name][operator]=co&filters[name][value]=ada')
    const dialog = await openExportDialog(page)
    const started = page.waitForResponse(
      (response) =>
        response.url().endsWith('/customers/exports') && response.request().method() === 'POST',
    )
    await dialog.getByRole('button', { name: 'JSON', exact: true }).click()
    expect((await started).ok()).toBe(true)
    await dialog.getByRole('button', { name: 'Close', exact: true }).first().click()
    await expect(dialog).toBeHidden()
    await page.reload()
    const reopened = await openExportDialog(page)
    const download = reopened.getByRole('button', { name: 'Download JSON' }).first()
    await expect(download).toBeVisible({ timeout: 15_000 })
    const downloaded = page.waitForEvent('download')
    await download.click()
    const file = await downloaded
    expect(file.suggestedFilename()).toMatch(/^customers-\d{8}-\d{6}\.json$/)
    const rows = JSON.parse(await readFile((await file.path())!, 'utf8')) as Array<{ name: string }>
    expect(rows.length).toBeGreaterThan(0)
    expect(rows.every((row) => row.name.toLowerCase().includes('ada'))).toBe(true)
  })

  test('rejects a request for a restricted property', async ({ request }) => {
    const response = await request.post(
      `${process.env.E2E_API_URL ?? 'http://localhost:3001'}/admin/api/data-transfer/customers/exports`,
      {
        data: { format: 'json', columns: ['password'] },
      },
    )
    expect(response.status()).toBe(403)
  })
})

test('browser export downloads a standard JSON document', async ({ page }) => {
  await page.route('**/admin/api/config', async (route) => {
    const response = await route.fetch()
    const config = await response.json()
    await route.fulfill({
      response,
      json: { ...config, features: { ...config.features, backgroundExport: false } },
    })
  })
  await page.goto('/resources/customers')
  const dialog = await openExportDialog(page)
  const download = page.waitForEvent('download')
  await dialog.getByRole('button', { name: /^JSON/i }).click()
  const file = await download
  const rows = JSON.parse(await readFile((await file.path())!, 'utf8')) as unknown[]
  expect(Array.isArray(rows)).toBe(true)
  expect(rows.length).toBeGreaterThan(0)
})
