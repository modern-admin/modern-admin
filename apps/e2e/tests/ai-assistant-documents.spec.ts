import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { expect, test, type Page } from '@playwright/test'
import {
  EMPTY_DASHBOARD,
  ModernAdmin,
  uuidv7,
  type AssistantPresentation,
} from '@modern-admin/core'

async function openDocumentPreview(page: Page, format: 'report' | 'presentation') {
  const user = { id: uuidv7(), role: 'viewer', name: 'Demo', email: 'demo@example.org' }
  const config = await new ModernAdmin().toJSON(user)
  const taskId = uuidv7()
  const conversationId = uuidv7()
  const title = 'Quarterly review'
  const presentation: AssistantPresentation = {
    blocks: [
      {
        kind: 'document',
        title,
        document: {
          version: 1,
          title,
          format,
          theme: { template: 'executive' },
          pages: [
            {
              title: 'Overview',
              layout: 'cover',
              sections: [
                {
                  blocks: [{ id: uuidv7(), content: { kind: 'text', text: 'First slide' } }],
                },
              ],
            },
            {
              title: 'Performance',
              sections: [
                {
                  columns: 2,
                  blocks: [
                    {
                      id: uuidv7(),
                      span: 2,
                      content: {
                        kind: 'table',
                        title: 'Orders',
                        source: 'orders',
                        columns: ['Order', 'Total'],
                        rows: Array.from({ length: 80 }, (_, i) => [`Order ${i + 1}`, i]),
                        partial: false,
                      },
                    },
                  ],
                },
              ],
            },
          ],
        },
      },
    ],
    messages: [
      {
        version: '1.0',
        createSurface: {
          surfaceId: taskId,
          catalogId: 'https://modern-admin.dev/a2ui/documents/v1.json',
        },
      },
      {
        version: '1.0',
        updateComponents: {
          surfaceId: taskId,
          components: [
            { id: 'root', component: 'AssistantStack', children: ['block0'] },
            { id: 'block0', component: 'document' },
          ],
        },
      },
    ],
  }
  const responses: Record<string, unknown> = {
    config: { ...config, features: { ...config.features, aiAssistant: true } },
    'auth/me': { user },
    dashboard: { dashboard: EMPTY_DASHBOARD },
    'ai-assistant/settings': { enabled: true, configured: true, canChat: true },
    'ai-assistant/chats': [
      {
        taskId,
        conversationId,
        title,
        status: 'succeeded',
        updatedAt: new Date().toISOString(),
      },
    ],
    ['ai-assistant/tasks/' + taskId]: {
      id: taskId,
      status: 'succeeded',
      input: { messages: [{ role: 'user', content: 'Make a deck' }] },
      output: { text: 'The deck is ready.', presentation },
    },
  }
  await page.route('**/admin/api/**', (route) => {
    const path = new URL(route.request().url()).pathname.split('/admin/api/')[1]!
    return route.fulfill({ json: responses[path] ?? {} })
  })
  await page.setViewportSize({ width: 375, height: 840 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Open AI assistant' }).click()
  await page.getByRole('button', { name: 'Chat history' }).click()
  await page.getByRole('menuitem', { name: title }).click()
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  await expect(page.getByPlaceholder('Ask about your data…')).toHaveValue(new RegExp(taskId))
  await page.getByRole('button', { name: 'Preview', exact: true }).click()
  return page.getByRole('dialog', { name: title })
}

test('assistant documents reopen from history and slides work in the offline HTML', async ({
  page,
  context,
}, testInfo) => {
  const preview = await openDocumentPreview(page, 'presentation')
  const frame = preview.frameLocator('iframe')
  await expect(frame.getByRole('heading', { name: 'Overview' })).toBeVisible()
  const slideRatio = await frame.locator('#page-1').evaluate((element) => {
    const { width, height } = element.getBoundingClientRect()
    return width / height
  })
  expect(slideRatio).toBeCloseTo(16 / 9, 2)
  // The sandboxed iframe needs a rendered frame before it can receive pointer input.
  await preview.locator('iframe').evaluate(
    (element) =>
      new Promise<void>((ready) => {
        const frame = element as HTMLIFrameElement
        const painted = () => requestAnimationFrame(() => requestAnimationFrame(() => ready()))
        if (frame.contentWindow) painted()
        else frame.addEventListener('load', painted, { once: true })
      }),
  )
  await frame.getByRole('button', { name: 'Next', exact: true }).click()
  await expect(frame.getByRole('heading', { name: 'Performance' })).toBeVisible()
  await expect(frame.getByRole('heading', { name: 'Overview' })).toBeHidden()
  const pending = page.waitForEvent('download')
  await preview.getByRole('button', { name: 'Download HTML' }).click()
  const download = await pending
  expect(download.suggestedFilename()).toBe('Quarterly review.html')
  const path = testInfo.outputPath('download.html')
  await download.saveAs(path)
  expect(await readFile(path, 'utf8')).toContain('<!doctype html>')
  const offline = await context.newPage()
  await context.setOffline(true)
  await offline.goto(pathToFileURL(path).href)
  await offline.getByRole('button', { name: 'Next', exact: true }).click()
  await expect(offline.getByRole('heading', { name: 'Performance' })).toBeVisible()
  await offline.keyboard.press('ArrowLeft')
  await expect(offline.getByRole('heading', { name: 'Overview' })).toBeVisible()
  await offline.emulateMedia({ media: 'print' })
  await expect(offline.getByRole('heading', { name: 'Performance' })).toBeVisible()
  await expect(offline.getByRole('button', { name: 'Next', exact: true })).toBeHidden()
  await offline.emulateMedia({ media: 'screen' })
  await offline.evaluate(() => {
    window.addEventListener(
      'beforeprint',
      () => {
        const last = document.querySelector('.print-page:last-child')
        const tableEnd = last?.querySelector('tbody tr:last-child')?.getBoundingClientRect().bottom
        document.body.dataset.lastRowFits = String(
          last && tableEnd !== undefined && tableEnd <= last.getBoundingClientRect().bottom,
        )
      },
      { once: true },
    )
  })
  const pdf = await offline.pdf({ preferCSSPageSize: true })
  expect(pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)).toHaveLength(2)
  await expect(offline.locator('body')).toHaveAttribute('data-last-row-fits', 'true')
})

test('report links scroll within the sandboxed preview', async ({ page }) => {
  const preview = await openDocumentPreview(page, 'report')
  const frame = preview.frameLocator('iframe')
  await frame.getByRole('link', { name: 'Performance' }).press('Enter')
  await expect(frame.locator('#page-2')).toBeFocused()
  expect(await frame.locator('body').evaluate(() => location.href)).toBe('about:srcdoc')
})
