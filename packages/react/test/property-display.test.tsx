import { describe, expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { QueryClient } from '@tanstack/react-query'
import { ModernAdminProvider } from '../src/provider.js'
import { I18nProvider } from '../src/i18n.js'
import { PropertyDisplay } from '../src/property-renderer.js'
import type { PropertyJSON } from '../src/types.js'

const status = {
  path: 'status',
  label: 'Status',
  type: 'enum',
  isArray: false,
  availableValues: [
    { value: 'DRAFT', label: 'Draft' },
    { value: 'PUBLISHED', label: 'Published' },
  ],
} as PropertyJSON

const render = (property: PropertyJSON, value: unknown, view: 'list' | 'show'): string =>
  renderToStaticMarkup(
    <ModernAdminProvider queryClient={new QueryClient()}>
      <I18nProvider forceLocale="en">
        <PropertyDisplay property={property} value={value} view={view} />
      </I18nProvider>
    </ModernAdminProvider>,
  )

describe('PropertyDisplay availableValues', () => {
  for (const type of ['enum', 'string', 'textarea', 'color', 'reference'] as const) {
    test.each(['list', 'show'] as const)(
      `renders the ${type} option label in the %s view`,
      (view) => {
        const html = render({ ...status, type }, 'PUBLISHED', view)
        expect(html).toContain('>Published<')
        expect(html).not.toContain('PUBLISHED')
      },
    )
  }

  test('keeps the swatch for a valid color', () => {
    const color = { ...status, type: 'color', availableValues: [{ value: '#abc', label: 'Sky' }] }
    expect(render(color, '#abc', 'show')).toContain('background-color:#abc')
  })

  test('renders a label for every item of an array value', () => {
    expect(render({ ...status, isArray: true }, ['DRAFT', 'PUBLISHED'], 'list')).toContain(
      '>Draft, Published<',
    )
  })

  test('matches non-string values against their declared option', () => {
    const priority = { ...status, availableValues: [{ value: '1', label: 'High' }] }
    expect(render(priority, 1, 'show')).toContain('>High<')
  })

  test('keeps a value that is not among the declared options', () => {
    expect(render(status, 'ARCHIVED', 'list')).toContain('>ARCHIVED<')
  })
})
