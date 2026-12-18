import { readFile } from 'node:fs/promises'
import { uuidv7, type DashboardBlob } from '@modern-admin/core'
import { expect, test } from '@playwright/test'
import { saveDashboard } from './_dashboard.js'

const api = `${process.env.E2E_API_URL ?? 'http://localhost:3001'}/admin/api`

test('a background export is accessible from the activity center', async ({ page }) => {
  await page.goto('/resources/customers')
  await page.getByRole('button', { name: 'Export', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: /export records/i })
  const started = page.waitForResponse(
    (response) =>
      response.url().endsWith('/customers/exports') && response.request().method() === 'POST',
  )
  await dialog.getByRole('button', { name: 'CSV', exact: true }).click()
  const response = await started
  expect(response.ok()).toBe(true)
  const { id } = (await response.json()) as { id: string }
  await dialog.getByRole('button', { name: 'Close', exact: true }).first().click()
  await page.getByRole('link', { name: /^Notifications/ }).click()
  await page.getByRole('tab', { name: 'Background jobs', exact: true }).click()

  const job = page.locator('[data-slot=card]').filter({ hasText: id })
  await expect(job.getByText('Ready', { exact: true })).toBeVisible({ timeout: 15_000 })
  const downloaded = page.waitForEvent('download')
  await job.getByRole('button', { name: 'Download result' }).click()
  const file = await downloaded
  expect(await readFile(await file.path(), 'utf8')).toContain('ada.lovelace1@example.com')

  await page.getByRole('tab', { name: 'Notifications', exact: true }).click()
  const notification = page
    .locator('[data-slot=card]')
    .filter({ has: page.locator(`a[href$="job=${id}"]`) })
  await notification.getByRole('button', { name: 'Mark as read', exact: true }).click()
  await expect(notification.getByText('Unread', { exact: true })).toHaveCount(0)
  await page.reload()
  await expect(notification.getByRole('link', { name: 'Open job' })).toBeVisible()
  await expect(notification.getByText('Unread', { exact: true })).toHaveCount(0)
})

test('an operator can configure an alert for a saved dashboard metric', async ({
  page,
  request,
}) => {
  const dashboardUrl = api + '/dashboard'
  const response = await request.get(dashboardUrl)
  expect(response.ok()).toBe(true)
  const { dashboard } = (await response.json()) as { dashboard: DashboardBlob }
  const chartId = uuidv7()
  const timestamp = new Date().toISOString()
  const title = `Customers in the current window ${chartId}`
  const chart = {
    id: chartId,
    title,
    visualisation: 'kpi',
    resource: 'customers',
    dateField: 'createdAt',
    metric: 'count',
    step: 'all',
    timeRange: { preset: '7d' },
    createdAt: timestamp,
    updatedAt: timestamp,
  }
  expect(
    (
      await saveDashboard(request, dashboardUrl, {
        data: { ...dashboard, charts: [...dashboard.charts, chart] },
      })
    ).ok(),
  ).toBe(true)

  try {
    await page.goto('/activity?tab=alerts')
    await page.getByRole('button', { name: 'New alert' }).click()
    const editor = page.getByRole('dialog', { name: 'New alert' })
    await editor.getByRole('combobox', { name: 'Dashboard metric' }).click()
    await page.getByRole('option', { name: title, exact: true }).click()
    await editor.getByLabel('Threshold').fill('12')
    await editor.getByLabel('Consecutive windows').fill('3')
    await editor.getByRole('button', { name: 'Save', exact: true }).click()

    const rule = page.locator('[data-slot=card]').filter({ hasText: title })
    await expect(rule.getByText('3 consecutive windows')).toBeVisible()
    await page.reload()
    await expect(rule.getByText('3 consecutive windows')).toBeVisible()
    await rule.getByRole('button', { name: 'Delete' }).click()
    await page
      .getByRole('alertdialog')
      .getByRole('button', { name: 'Confirm', exact: true })
      .click()
    await expect(rule).toHaveCount(0)
  } finally {
    const current = await request.get(dashboardUrl)
    const { dashboard: latest } = (await current.json()) as { dashboard: DashboardBlob }
    await saveDashboard(request, dashboardUrl, {
      data: { ...latest, charts: latest.charts.filter((candidate) => candidate.id !== chartId) },
    })
  }
})
