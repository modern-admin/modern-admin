import { expect, test } from '@playwright/test'
import { EMPTY_DASHBOARD, ModernAdmin, chartDefZ, uuidv7 } from '@modern-admin/core'

// Exercise the real A2UI renderer and event bridge without a provider or shared writes.
test('a dashboard draft can be inspected, applied and undone from chat', async ({ page }) => {
  const user = { id: uuidv7(), role: 'admin', name: 'Demo', email: 'demo@example.org' }
  const config = await new ModernAdmin().toJSON(user)
  const taskId = uuidv7()
  const now = new Date().toISOString()
  const first = { id: uuidv7(), name: 'Original tab', order: 0, createdAt: now, updatedAt: now }
  const second = { ...first, id: uuidv7(), order: 1, name: 'Added tab' }
  const before = { ...EMPTY_DASHBOARD, groups: [first] }
  const after = {
    ...before,
    groups: [first, second],
    charts: [
      chartDefZ.parse({
        id: uuidv7(),
        groupId: second.id,
        title: 'Draft orders',
        resource: 'orders',
        dateField: 'createdAt',
        metric: 'count',
        timeRange: { preset: '7d' },
        visualisation: 'line',
        step: 'day',
        createdAt: now,
        updatedAt: now,
      }),
    ],
  }
  let status = 'pending'
  const decisions: string[] = []
  await page.route('**/admin/api/**', async (route) => {
    const req = route.request()
    const path = new URL(req.url()).pathname.split('/admin/api/')[1]!
    if (path === 'ai-assistant/tasks/' + taskId + '/dashboard') {
      if (req.method() === 'POST') {
        const { action } = req.postDataJSON()
        expect(req.postDataJSON()).toEqual({ action })
        decisions.push(action)
        status = action === 'apply' ? 'applied' : 'undone'
      }
      const actions =
        status === 'pending' ? ['apply', 'discard'] : status === 'applied' ? ['undo'] : []
      const root = {
        id: 'root',
        component: 'DashboardReview',
        status,
        ...Object.fromEntries(actions.map((name) => [name, { event: { name } }])),
      }
      return route.fulfill({
        json: {
          before,
          after,
          status,
          messages: [
            {
              version: '1.0',
              createSurface: {
                surfaceId: taskId,
                catalogId: 'https://modern-admin.dev/a2ui/dashboard/v1.json',
              },
            },
            { version: '1.0', updateComponents: { surfaceId: taskId, components: [root] } },
          ],
        },
      })
    }
    const responses: Record<string, unknown> = {
      config: { ...config, features: { ...config.features, aiAssistant: true } },
      'auth/me': { user },
      dashboard: { dashboard: status === 'applied' ? after : before },
      timeseries: { supported: true, series: [] },
      'ai-assistant/settings': { enabled: true, configured: true, canChat: true },
      'ai-assistant/chats': [],
      'ai-assistant/chat': { taskId, status: 'pending' },
      ['ai-assistant/tasks/' + taskId]: {
        id: taskId,
        status: 'succeeded',
        output: { text: 'Proposed edits', dashboardReview: true },
      },
    }
    return route.fulfill({ json: responses[path] ?? {} })
  })
  await page.setViewportSize({ width: 375, height: 840 })
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await button('Open AI assistant').click()
  const input = page.getByPlaceholder('Ask about your data…')
  await input.fill('Add an orders chart')
  await input.press('Enter')
  await button('Preview').click()
  const preview = page.getByRole('dialog', { name: 'Dashboard changes' })
  await expect(preview.getByText('Draft orders')).toBeVisible()
  await preview.getByRole('tab', { name: 'Before' }).click()
  await expect(preview.getByText('No charts yet')).toBeVisible()
  await page.keyboard.press('Escape')
  expect(decisions).toEqual([])
  await button('Apply').click()
  await button('Undo changes').click()
  await expect(page.getByText('Previous dashboard restored.')).toBeVisible()
  expect(decisions).toEqual(['apply', 'undo'])
})
