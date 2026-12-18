import { expect, test } from '@playwright/test'

test('a reload during an API restart keeps the existing session', async ({ page }) => {
  await page.goto('/')
  const home = page.getByRole('link', { name: 'Home', exact: true })
  await expect(home).toBeVisible()

  let probes = 0
  await page.route('**/admin/api/auth/me', (route) => {
    probes++
    return probes <= 4 ? route.abort('connectionrefused') : route.continue()
  })
  await page.reload()
  await expect(page.getByText('Something went wrong. Please retry.')).toBeVisible({
    timeout: 12_000,
  })
  await expect(page.locator('#login-email')).toBeHidden()
  await expect(home).toBeVisible({ timeout: 15_000 })
  expect(probes).toBe(5)
})

test('the demo login recovers when its first sign-in attempt is unavailable', async ({
  page,
  context,
}) => {
  await context.clearCookies()
  let signIns = 0
  await page.route('**/api/auth/sign-in/email', (route) => {
    signIns++
    return signIns === 1 ? route.fulfill({ status: 503 }) : route.continue()
  })
  await page.goto('/')
  const home = page.getByRole('link', { name: 'Home', exact: true })
  await expect(home).toBeVisible({ timeout: 15_000 })
  expect(signIns).toBeGreaterThanOrEqual(2)

  const attempts = signIns
  await page.reload()
  await expect(home).toBeVisible()
  expect(signIns).toBe(attempts)
})
