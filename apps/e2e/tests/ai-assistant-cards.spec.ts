import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import {
  EMPTY_DASHBOARD,
  ModernAdmin,
  uuidv7,
  type AssistantBlock,
  type AssistantAnswer,
} from '@modern-admin/core'

test('A2UI prompts submit into the same chat and analytics survive reopening it', async ({
  page,
}) => {
  const user = { id: uuidv7(), role: 'viewer', name: 'Demo', email: 'demo@example.org' }
  const config = await new ModernAdmin().toJSON(user)
  const filename = 'Отчёт за неделю.md'
  const content =
    '# Отчёт\n\n**Итого** 15\n\n| День | Заказы |\n| --- | --- |\n| Пн | 5 |\n| Вт | 10 |\n'
  const turns: AssistantBlock[][] = [
    [{ kind: 'choice', title: 'Report', options: ['Sales', 'Inventory'] }],
    [
      { kind: 'markdown', title: filename, content, bytes: Buffer.byteLength(content) },
      {
        kind: 'form',
        title: 'Report settings',
        fields: [
          { label: 'Region', type: 'text', required: true },
          { label: 'Groups', type: 'multi', required: true, options: ['Day', 'Month', 'Week'] },
        ],
      },
    ],
    [
      { kind: 'summary', title: 'Highlights', items: ['Orders rose this week'] },
      { kind: 'metric', title: 'Total orders', value: 15, source: 'orders' },
      {
        kind: 'chart',
        title: 'Order volume',
        style: 'area',
        source: 'orders',
        partial: false,
        labels: ['Monday', 'Tuesday'],
        series: [{ label: 'Orders', values: [5, 10] }],
      },
      {
        kind: 'table',
        title: 'By day',
        columns: ['Day', 'Orders'],
        rows: [
          ['Monday', 5],
          ['Tuesday', 10],
        ],
        partial: true,
        source: 'orders',
      },
    ],
  ]
  const tasks: Record<string, unknown> = {}
  const answers: AssistantAnswer[] = []
  const presentations: { taskId: string; index: number }[] = []
  let conversationId: string | undefined
  await page.route('**/admin/api/**', async (route) => {
    const req = route.request()
    const path = new URL(req.url()).pathname.split('/admin/api/')[1]!
    if (path === 'ai-assistant/chat') {
      const input = req.postDataJSON()
      conversationId ??= input.conversationId
      expect(input.conversationId).toBe(conversationId)
      if (input.answer) answers.push(input.answer)
      const taskId = uuidv7()
      const blocks = turns[presentations.length]!
      presentations.push({ taskId, index: input.messages.length })
      const nodes = blocks.map(({ kind }, i) => ({
        id: 'block' + i,
        component: kind,
        ...(kind === 'choice' || kind === 'form' ? { reply: { event: { name: 'reply' } } } : {}),
      }))
      const messages = [
        {
          version: '1.0',
          createSurface: {
            surfaceId: taskId,
            catalogId: 'https://modern-admin.dev/a2ui/assistant/v1.json',
          },
        },
        {
          version: '1.0',
          updateComponents: {
            surfaceId: taskId,
            components: [
              { id: 'root', component: 'AssistantStack', children: nodes.map((n) => n.id) },
              ...nodes,
            ],
          },
        },
      ]
      tasks['ai-assistant/tasks/' + taskId] = {
        id: taskId,
        input,
        status: 'succeeded',
        output: { text: 'Here you go', presentation: { blocks, messages } },
      }
      return route.fulfill({ json: { taskId, status: 'pending' } })
    }
    const responses: Record<string, unknown> = {
      config: { ...config, features: { ...config.features, aiAssistant: true } },
      'auth/me': { user },
      dashboard: { dashboard: EMPTY_DASHBOARD },
      'ai-assistant/settings': { enabled: true, configured: true, canChat: true },
      'ai-assistant/chats': conversationId
        ? [
            {
              conversationId,
              taskId: presentations.at(-1)?.taskId,
              presentations,
              title: 'Build report',
              status: 'succeeded',
              updatedAt: new Date().toISOString(),
            },
          ]
        : [],
      ...tasks,
    }
    return route.fulfill({ json: responses[path] ?? {} })
  })
  await page.setViewportSize({ width: 375, height: 840 })
  await page.goto('/')
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
  const checkDownload = async () => {
    const pending = page.waitForEvent('download')
    await page.getByRole('button', { name: /Download.*Отчёт за неделю\.md/ }).click()
    const download = await pending
    expect(download.suggestedFilename()).toBe(filename)
    expect(await readFile(await download.path(), 'utf8')).toBe(content)
    await expect(page.getByText('**Итого**', { exact: false })).toHaveCount(0)
  }
  await click('Open AI assistant')
  const input = page.getByPlaceholder('Ask about your data…')
  await input.fill('Build report')
  await input.press('Enter')
  await page.getByText('Sales', { exact: true }).click()
  await click('Send reply')
  const form = page.getByRole('form', { name: 'Report settings' })
  await expect(form).toBeVisible()
  await checkDownload()
  await click('Send reply')
  await expect(form.getByLabel('Region')).toHaveAttribute('aria-invalid', 'true')
  await form.getByLabel('Region').fill('North')
  await form.getByText('Day', { exact: true }).click()
  await form.getByText('Week', { exact: true }).click()
  await click('Send reply')
  await expect(page.getByText('Orders rose this week')).toBeVisible()
  await expect(page.locator('.recharts-area').first()).toBeVisible()
  await expect(page.getByRole('table', { name: 'By day' }).getByText('Tuesday')).toBeVisible()
  await expect(page.getByText('Partial results')).toBeVisible()
  expect(answers).toEqual([
    { taskId: presentations[0]!.taskId, values: [['Sales']] },
    { taskId: presentations[1]!.taskId, values: [['North'], ['Day', 'Week']] },
  ])
  await click('New chat')
  await click('Chat history')
  await page.getByRole('menuitem', { name: /Build report/ }).click()
  await expect(page.getByText('Order volume')).toBeVisible()
  await expect(page.getByText('Report settings', { exact: true })).toBeVisible()
  await checkDownload()
  await expect(page.getByRole('button', { name: 'Send reply' })).toHaveCount(0)
})
