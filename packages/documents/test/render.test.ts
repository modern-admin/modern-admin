import { createHash } from 'node:crypto'
import { expect, test } from 'bun:test'
import { uuidv7, type AssistantDocument } from '@modern-admin/core'
import { renderAssistantDocument } from '../src/index.js'

test('exports styled offline slides and keeps document data inert', () => {
  const title = 'Orders <script>invalid()</script>'
  const document: AssistantDocument = {
    version: 1,
    format: 'presentation',
    title,
    theme: { template: 'editorial', accent: '#2457aa' },
    pages: [
      {
        title,
        sections: [
          {
            columns: 2,
            blocks: [
              {
                id: uuidv7(),
                span: 2,
                content: {
                  kind: 'markdown',
                  text: 'Inline `code`\n\n<img src="https://example.test/asset">\n\n[Link](https://example.test/link)',
                },
              },
              {
                id: uuidv7(),
                content: {
                  kind: 'chart',
                  title: 'Orders',
                  source: 'orders',
                  partial: true,
                  style: 'line',
                  labels: ['One', 'Two', 'Three', 'Four'],
                  series: [{ label: 'Count', values: [0, 5, null, 2] }],
                },
              },
            ],
          },
        ],
      },
    ],
  }
  const html = renderAssistantDocument(document)
  expect(html).toStartWith('<!doctype html>')
  expect(html).toContain('Orders &lt;script&gt;')
  expect(html).toContain('<code>code</code>')
  expect(html).toContain('&lt;img')
  expect(html).not.toContain('href="https://')
  expect(html).not.toContain('<img src="https://')
  expect(html).toContain('<svg')
  expect(html).toContain('Partial results')
  expect(html).toContain('@media print')
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)]
  expect(scripts).toHaveLength(1)
  expect(html).toContain(`sha256-${createHash('sha256').update(scripts[0]![1]!).digest('base64')}`)
  expect(renderAssistantDocument(document, { thumbnail: true })).not.toContain('<script>')
})

test('formats percentage points and ratios consistently, including saved version 1 metrics', () => {
  const metric = {
    kind: 'metric',
    title: 'Metric',
    source: 'orders',
    numberFormat: 'percent',
  } as const
  const html = renderAssistantDocument({
    version: 1,
    format: 'report',
    title: 'Orders',
    theme: { template: 'executive' },
    pages: [
      {
        title: 'Overview',
        sections: [
          {
            blocks: [
              { ...metric, value: 35.25, percentScale: 'points' as const },
              { ...metric, value: 0.3525, percentScale: 'ratio' as const },
              { ...metric, value: 0.3525 },
              { kind: 'progress' as const, title: 'Progress', source: 'orders', value: 35.25 },
            ].map((content) => ({ id: uuidv7(), content })),
          },
        ],
      },
    ],
  })
  expect(
    [...html.matchAll(/<strong class="value">([^<]+)<\/strong>/g)].map((match) => match[1]),
  ).toEqual(Array(4).fill('35.25%'))
})
