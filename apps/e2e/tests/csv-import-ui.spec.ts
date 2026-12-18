import { expect, test, type APIRequestContext } from '@playwright/test'
import { uuidv7 } from '@modern-admin/core'

const api = 'http://localhost:3001/admin/api/resources/customers'

async function find(request: APIRequestContext, email: string) {
  const params = new URLSearchParams({
    'filters[email][operator]': 'eq',
    'filters[email][value]': email,
  })
  const response = await request.get(`${api}/actions/list?${params}`)
  expect(response.ok()).toBe(true)
  return (await response.json()).records as Array<{ id: string; params: { name: string } }>
}

test('maps CSV at 375px, previews without writing, and safely imports corrected rows', async ({
  page,
  request,
}) => {
  const email = `import-${uuidv7()}@example.test`
  const secondEmail = `import-${uuidv7()}@example.test`
  await page.goto('/resources/customers')
  await page.setViewportSize({ width: 375, height: 812 })
  await page.getByRole('button', { name: 'Import CSV' }).click()
  const dialog = page.getByRole('dialog', { name: 'Import CSV' })
  await expect(dialog).toBeVisible()
  const bounds = (await dialog.boundingBox())!
  expect(bounds.x).toBeGreaterThanOrEqual(0)
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(375)

  async function upload(contents: string) {
    await dialog.getByLabel('CSV file').setInputFiles({
      name: 'customers.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(contents),
    })
  }
  async function mapName() {
    await dialog.getByRole('combobox', { name: 'Display name' }).click()
    await page.getByRole('option', { name: /^Full name/ }).click()
  }
  try {
    await upload(
      `email,Display name\r\n${email.toUpperCase()}," Import, Customer "\r\n${secondEmail},\r\n`,
    )
    await mapName()
    await dialog.getByRole('button', { name: 'Check data' }).click()
    await expect(dialog.getByRole('status')).toContainText('Ready: 1')
    await expect(dialog.getByRole('status')).toContainText('Errors: 1')
    expect(await find(request, email)).toHaveLength(0)
    await dialog.getByRole('button', { name: 'Import 1 rows' }).click()
    await expect(dialog.getByRole('status')).toContainText('Imported: 1')
    expect((await find(request, email))[0]?.params.name).toBe('Import, Customer')
    expect(await find(request, secondEmail)).toHaveLength(0)

    await upload(`email,Display name\n${email},Ignored\n${secondEmail},Corrected\n`)
    await mapName()
    await dialog.getByRole('combobox', { name: 'Existing records' }).click()
    await page.getByRole('option', { name: 'Skip existing records' }).click()
    await dialog.getByRole('button', { name: 'Check data' }).click()
    await expect(dialog.getByText('Skipped', { exact: true })).toBeVisible()
    await dialog.getByRole('button', { name: 'Import 1 rows' }).click()
    await expect(dialog.getByRole('status')).toContainText('Imported: 1')
    const existing = await find(request, email)
    expect(existing).toHaveLength(1)
    expect(existing[0]?.params.name).toBe('Import, Customer')
    expect((await find(request, secondEmail))[0]?.params.name).toBe('Corrected')

    await upload(`email,name\n${email},Updated\n`)
    await dialog.getByRole('combobox', { name: 'Existing records' }).click()
    await page.getByRole('option', { name: 'Update existing records' }).click()
    await dialog.getByRole('button', { name: 'Check data' }).click()
    await expect(dialog.getByText('Ready to update', { exact: true })).toBeVisible()
    await dialog.getByRole('button', { name: 'Import 1 rows' }).click()
    await expect(dialog.getByRole('status')).toContainText('Imported: 1')
    const updated = await find(request, email)
    expect(updated).toHaveLength(1)
    expect(updated[0]?.id).toBe(existing[0]?.id)
    expect(updated[0]?.params.name).toBe('Updated')
  } finally {
    for (const address of [email, secondEmail]) {
      for (const { id } of await find(request, address))
        await request.delete(`${api}/records/${id}/actions/delete`)
    }
  }
})
