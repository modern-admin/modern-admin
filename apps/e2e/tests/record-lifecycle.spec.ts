import { expect, test } from '@playwright/test'
import { uuidv7 } from '@modern-admin/core'

test('keeps unsaved changes on conflict and restores a record from the recycle bin', async ({
  page,
}) => {
  const id = uuidv7()
  const firstVersion = uuidv7()
  const latestVersion = uuidv7()
  const original = 'Original name'
  const latest = 'Other administrator'
  const draft = 'My unsaved changes'
  const recordActions = ['show', 'edit', 'delete']
  let archived = false
  let version = firstVersion

  const row = () => ({
    id,
    title: version === firstVersion ? original : latest,
    version,
    params: {
      id,
      email: id + '@example.test',
      name: version === firstVersion ? original : latest,
      tier: 'free',
    },
    errors: {},
    baseError: null,
    populated: {},
    recordActions: archived ? ['restore'] : recordActions,
  })

  await page.route('**/admin/api/config', async (route) => {
    const response = await route.fetch()
    const config = await response.json()
    const customers = config.resources.find(
      (resource: { id: string }) => resource.id === 'customers',
    )
    customers.recycleBin = true
    customers.actions.push(
      { name: 'trash', actionType: 'resource', resourceId: 'customers' },
      { name: 'restore', actionType: 'record', resourceId: 'customers' },
    )
    await route.fulfill({ response, json: config })
  })
  await page.route('**/admin/api/resources/customers/**', async (route) => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/actions/show')) return route.fulfill({ json: { record: row() } })
    if (path.endsWith('/actions/edit')) {
      expect(route.request().headers()['if-match']).toBe(`"${firstVersion}"`)
      version = latestVersion
      return route.fulfill({ status: 409, json: { message: 'record:versionConflict' } })
    }
    if (path.endsWith('/actions/delete')) {
      archived = true
      return route.fulfill({ json: { record: row() } })
    }
    if (path.endsWith('/actions/restore')) {
      archived = false
      return route.fulfill({ json: { record: row() } })
    }
    if (path.endsWith('/actions/list') || path.endsWith('/actions/trash')) {
      const records = archived === path.endsWith('/actions/trash') ? [row()] : []
      return route.fulfill({
        json: { records, meta: { total: records.length, page: 1, perPage: 20 } },
      })
    }
    await route.continue()
  })

  await page.goto('/resources/customers/' + id + '/edit')
  const name = page.getByRole('textbox', { name: 'Full name', exact: true })
  await expect(name).toHaveValue(original)
  await name.fill(draft)
  await page.getByRole('button', { name: /^save$/i }).click()
  await expect(name).toHaveValue(draft)
  await page.getByRole('button', { name: 'Load latest version' }).click()
  await expect(name).toHaveValue(latest)

  await page.goto('/resources/customers/' + id)
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete', exact: true }).click()
  const trash = page.getByRole('button', { name: 'Recycle bin' })
  await trash.click()
  const dialog = page.getByRole('dialog', { name: 'Recycle bin' })
  await expect(dialog.getByText(latest, { exact: true })).toBeVisible()
  await dialog.getByRole('button', { name: 'Restore', exact: true }).click()
  await expect(dialog.getByText('No deleted records')).toBeVisible()
  await dialog.getByRole('button', { name: 'Close' }).click()
  await expect(page.getByRole('cell', { name: latest, exact: true })).toBeVisible()
})
