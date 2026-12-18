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

test('CSV select opens beyond the dialog without changing its scroll area', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto('/resources/customers')
  await page.getByRole('button', { name: 'Import CSV' }).click()
  const dialog = page.getByRole('dialog', { name: 'Import CSV', includeHidden: true })
  const duplicates = dialog.getByRole('combobox', { name: 'Existing records' })
  await expect(duplicates).toBeVisible()

  const dimensions = () =>
    dialog.evaluate(({ clientHeight, scrollHeight, scrollTop }) => ({
      clientHeight,
      scrollHeight,
      scrollTop,
    }))
  const closed = await dimensions()
  expect(closed.scrollHeight).toBe(closed.clientHeight)

  await duplicates.click()
  const listbox = page.getByRole('listbox')
  await expect(listbox).toBeVisible()
  expect(await dimensions()).toEqual(closed)
  await expect
    .poll(async () => {
      const dialogBox = (await dialog.boundingBox())!
      return listbox.evaluate((element, dialogBottom) => {
        const box = element.getBoundingClientRect()
        if (box.bottom <= dialogBottom + 2) return false
        return element.contains(document.elementFromPoint(box.left + box.width / 2, box.bottom - 2))
      }, dialogBox.y + dialogBox.height)
    })
    .toBe(true)

  await page.keyboard.press('Escape')
  await expect(duplicates).toBeFocused()
  await expect(dialog).toBeVisible()
  await duplicates.click()
  await page.getByRole('option', { name: 'Skip existing records' }).click()
  await expect(duplicates).toHaveText('Skip existing records')
})

test.describe('Touch CSV select', () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true })

  test('a swipe scrolls the options while the dialog stays in place', async ({ page }) => {
    await page.goto('/resources/customers')
    await page.getByRole('button', { name: 'Import CSV' }).tap()
    const dialog = page.getByRole('dialog', { name: 'Import CSV', includeHidden: true })
    await dialog.getByLabel('CSV file').setInputFiles({
      name: 'customers.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('email,Display name\ncustomer@example.test,Customer\n'),
    })
    await dialog.getByRole('combobox', { name: 'Display name' }).tap()
    const options = page.getByRole('listbox').locator('[data-radix-select-viewport]')
    await expect(options).toBeVisible()
    const scrollTop = await dialog.evaluate((element) => element.scrollTop)
    const box = (await options.boundingBox())!
    const x = box.x + box.width / 2
    const y = box.y + box.height * 0.75
    const session = await page.context().newCDPSession(page)
    try {
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x, y }],
      })
      for (let step = 1; step <= 6; step++) {
        await session.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [{ x, y: y - (step * box.height) / 12 }],
        })
      }
      await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      await expect.poll(() => options.evaluate((element) => element.scrollTop)).toBeGreaterThan(0)
      expect(await dialog.evaluate((element) => element.scrollTop)).toBe(scrollTop)
    } finally {
      await session.detach()
    }
  })
})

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
    await dialog.getByRole('button', { name: 'Import rows (1)' }).click()
    await expect(dialog.getByRole('status')).toContainText('Imported: 1')
    expect((await find(request, email))[0]?.params.name).toBe('Import, Customer')
    expect(await find(request, secondEmail)).toHaveLength(0)

    await upload(`email,Display name\n${email},Ignored\n${secondEmail},Corrected\n`)
    await mapName()
    await dialog.getByRole('combobox', { name: 'Existing records' }).click()
    await page.getByRole('option', { name: 'Skip existing records' }).click()
    await dialog.getByRole('button', { name: 'Check data' }).click()
    await expect(dialog.getByText('Skipped', { exact: true })).toBeVisible()
    await dialog.getByRole('button', { name: 'Import rows (1)' }).click()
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
    await dialog.getByRole('button', { name: 'Import rows (1)' }).click()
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
