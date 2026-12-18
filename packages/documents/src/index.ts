import {
  assistantDocumentZ,
  type AssistantDocument,
  type AssistantDocumentData,
} from '@modern-admin/core'
import { Marked } from 'marked'
import { documentScript, documentStyles } from './styles.js'
import { renderChart } from './chart.js'
import { escapeHtml } from './escape-html.js'

export interface DocumentLabels {
  previous: string
  next: string
  fullscreen: string
  print: string
  navigation: string
  zoom: string
  partial: string
  source: string
}

const defaults: DocumentLabels = {
  previous: 'Previous',
  next: 'Next',
  fullscreen: 'Fullscreen',
  print: 'Print / Save PDF',
  navigation: 'Pages',
  zoom: 'Zoom',
  partial: 'Partial results',
  source: 'Source: {source}',
}

const markdown = new Marked({
  async: false,
  renderer: {
    html: ({ text }) => escapeHtml(text),
    link(token) {
      return this.parser.parseInline(token.tokens)
    },
    image: ({ text }) => escapeHtml(text),
  },
})

const themes = {
  executive: {
    accent: '#2457aa',
    canvas: '#e8eef5',
    paper: '#ffffff',
    panel: '#eff4fa',
    ink: '#15263b',
    font: 'system-ui',
  },
  analytics: {
    accent: '#0e6976',
    canvas: '#e7eeed',
    paper: '#ffffff',
    panel: '#eef7f6',
    ink: '#102d32',
    font: 'system-ui',
  },
  minimal: {
    accent: '#4c4c57',
    canvas: '#f0f0f2',
    paper: '#ffffff',
    panel: '#f6f6f8',
    ink: '#22222b',
    font: 'system-ui',
  },
  corporate: {
    accent: '#254d98',
    canvas: '#e6ecf7',
    paper: '#ffffff',
    panel: '#edf2fa',
    ink: '#152845',
    font: 'system-ui',
  },
  dark: {
    accent: '#a99cff',
    canvas: '#151623',
    paper: '#202234',
    panel: '#2b2e43',
    ink: '#f2f1ff',
    font: 'system-ui',
  },
  editorial: {
    accent: '#943d25',
    canvas: '#f1eadf',
    paper: '#fffcf6',
    panel: '#f9f0e2',
    ink: '#30251f',
    font: 'Georgia, serif',
  },
}

function variables(theme: AssistantDocument['theme']): string {
  const preset = themes[theme.template]
  const palette =
    theme.mode === 'dark'
      ? themes.dark
      : theme.mode === 'light' && theme.template === 'dark'
        ? themes.minimal
        : preset
  const font = theme.typography
    ? { sans: 'system-ui', serif: 'Georgia, serif', mono: 'ui-monospace, monospace' }[
        theme.typography
      ]
    : preset.font
  const {
    accent = palette.accent,
    background: paper = palette.paper,
    foreground: ink = palette.ink,
  } = theme
  const gap = { compact: '.65rem', comfortable: '1rem', spacious: '1.5rem' }[
    theme.density ?? 'comfortable'
  ]
  const cover =
    theme.gradient === false
      ? paper
      : 'linear-gradient(140deg, var(--paper) 50%, color-mix(in srgb, var(--accent) 15%, var(--paper)))'
  const series = theme.seriesColors?.map((color, i) => `--series-${i + 1}:${color};`).join('') ?? ''
  return `${series}--accent:${accent};--canvas:${palette.canvas};--paper:${paper};--panel:${palette.panel};--ink:${ink};--font:${font};--gap:${gap};--border:color-mix(in srgb, var(--ink) 17%, transparent);--radius:${theme.corners === 'square' ? '0' : '.75rem'};--cover:${cover}`
}

function dataMarkup(block: AssistantDocumentData, locale: string, labels: DocumentLabels): string {
  const numbers = new Intl.NumberFormat(locale, { maximumSignificantDigits: 17 })
  const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 2 })
  const title = escapeHtml(block.title)
  const cell = (value: string | number | boolean | null) =>
    value === null ? '' : escapeHtml(typeof value === 'number' ? numbers.format(value) : value)
  let content: string
  switch (block.kind) {
    case 'table':
      content = `<div class="table"><table aria-label="${title}"><thead><tr>${block.columns.map((column) => `<th scope="col">${escapeHtml(column)}</th>`).join('')}</tr></thead><tbody>${block.rows.map((row) => `<tr>${row.map((value) => `<td>${cell(value)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
      break
    case 'chart':
      content = renderChart(block, locale)
      break
    case 'progress':
      content = `<strong class="value">${escapeHtml(percent.format(block.value / 100))}</strong><progress value="${block.value}" max="100" aria-label="${title}"></progress>`
      break
    default: {
      const format =
        block.numberFormat === 'currency' && block.currency
          ? new Intl.NumberFormat(locale, { style: 'currency', currency: block.currency })
          : block.numberFormat === 'percent'
            ? percent
            : numbers
      // Earlier saved metrics stored ratios implicitly.
      const divisor = block.numberFormat === 'percent' && block.percentScale === 'points' ? 100 : 1
      const formatted = (value: number) => escapeHtml(format.format(value / divisor))
      content = `<strong class="value">${formatted(block.value)}</strong>`
      if (block.previous !== undefined) {
        const delta = block.value - block.previous
        content += `<span>${formatted(block.previous)} → ${formatted(block.value)}${Number.isFinite(delta) ? ` (${delta >= 0 ? '+' : ''}${formatted(delta)})` : ''}</span>`
      }
    }
  }
  const sourceNames =
    'previousSource' in block && block.previousSource
      ? `${block.source} · ${block.previousSource}`
      : block.source
  const source = escapeHtml(labels.source.replace('{source}', () => sourceNames))
  return `<div class="data"><h3>${title}</h3>${content}<span class="meta">${source}${'partial' in block && block.partial ? ` · ${escapeHtml(labels.partial)}` : ''}</span></div>`
}

function blockMarkup(
  block: AssistantDocument['pages'][number]['sections'][number]['blocks'][number]['content'],
  locale: string,
  labels: DocumentLabels,
): string {
  if ('source' in block) return dataMarkup(block, locale, labels)
  switch (block.kind) {
    case 'cover':
      return `<div class="cover-copy"><h2>${escapeHtml(block.title)}</h2>${block.subtitle ? `<p>${escapeHtml(block.subtitle)}</p>` : ''}</div>`
    case 'heading':
      return `<h3>${escapeHtml(block.title)}</h3>`
    case 'text':
      return `<p>${escapeHtml(block.text).replace(/\r?\n/g, '<br>')}</p>`
    case 'markdown':
      return `<div class="markdown">${markdown.parse(block.text, { async: false })}</div>`
    case 'image':
      return `<img class="document-image" src="${escapeHtml(block.asset)}" alt="${escapeHtml(block.alt)}">`
    case 'icon':
      return `<span class="labelled-icon"><b aria-hidden="true">${{ check: '✓', trend: '↗', info: 'ⓘ', star: '★' }[block.icon]}</b>${escapeHtml(block.label)}</span>`
    case 'divider':
      return '<hr>'
    case 'spacer':
      return `<div aria-hidden="true" class="spacer-${block.size}"></div>`
    case 'insight':
    case 'notice':
      return `<div class="insight"><h3>${escapeHtml(block.title)}</h3><p>${escapeHtml(block.text)}</p></div>`
    default: {
      const tag = block.kind === 'summary' ? 'ul' : 'ol'
      return `<div><h3>${escapeHtml(block.title)}</h3><${tag}>${block.items.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</${tag}></div>`
    }
  }
}

export function renderAssistantDocument(
  input: AssistantDocument,
  options: { locale?: string; labels?: DocumentLabels; thumbnail?: boolean } = {},
): string {
  const document = assistantDocumentZ.parse(input)
  const { locale: suppliedLocale = 'en', labels = defaults, thumbnail = false } = options
  let locale = 'en'
  try {
    locale = Intl.getCanonicalLocales(suppliedLocale)[0] ?? locale
  } catch {
    /* use the default locale */
  }
  const dir = /^(ar|fa|he|ur)(-|$)/.test(locale) ? 'rtl' : 'ltr'
  const pages = thumbnail ? document.pages.slice(0, 1) : document.pages
  const presentation = document.format === 'presentation'
  const title = escapeHtml(document.title)
  const button = (action: string, label: string) =>
    `<button data-${action} type="button">${escapeHtml(label)}</button>`
  const zoom = `<select data-zoom aria-label="${escapeHtml(labels.zoom)}">${[0.75, 1, 1.25, 1.5]
    .map(
      (level) =>
        `<option value="${level}"${level === 1 ? ' selected' : ''}>${escapeHtml(new Intl.NumberFormat(locale, { style: 'percent' }).format(level))}</option>`,
    )
    .join('')}</select>`
  const toolbar = `<div class="toolbar" hidden>${presentation ? button('previous', labels.previous) + '<output aria-live="polite"></output>' + button('next', labels.next) + button('fullscreen', labels.fullscreen) : ''}${zoom}${button('print', labels.print)}</div>`
  const nav = `<nav class="navigator" aria-label="${escapeHtml(labels.navigation)}">${pages.map((page, index) => `<a href="#page-${index + 1}">${escapeHtml(page.title)}</a>`).join('')}</nav>`
  const scriptPolicy = thumbnail ? '' : " 'sha256-Q2O43tuVGG705k4xrE2vQeUKauiyho9F77Vdu0OY6fg='"
  return `<!doctype html>
<html lang="${escapeHtml(locale)}" dir="${dir}" style="${variables(document.theme)}"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src${scriptPolicy || " 'none'"}; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title>
<style>${documentStyles}</style></head>
<body class="${document.format}${thumbnail ? ' thumb' : ''}"><div class="shell">
${thumbnail ? '' : toolbar + (pages.length > 1 ? nav : '')}
<main aria-label="${title}">${pages
    .map((page, index) => {
      const header =
        document.logo || document.header
          ? `<header>${document.logo ? `<img class="brand" src="${escapeHtml(document.logo.asset)}" alt="${escapeHtml(document.logo.alt)}">` : ''}${document.header ? `<span>${escapeHtml(document.header)}</span>` : ''}</header>`
          : ''
      const content = page.sections
        .map(
          (section) =>
            `<section class="section">${section.title ? `<h3>${escapeHtml(section.title)}</h3>` : ''}<div class="grid" style="--columns:${section.columns ?? 1}">${section.blocks.map((block) => `<div class="block${block.boxed ? ' boxed' : ''}" data-size="${block.textSize ?? 'md'}" data-weight="${block.weight ?? 'normal'}" style="--span:${Math.min(block.span ?? 1, section.columns ?? 1)};text-align:${block.align ?? 'start'}">${blockMarkup(block.content, locale, labels)}</div>`).join('')}</div></section>`,
        )
        .join('')
      const footer = document.footer ? `<footer>${escapeHtml(document.footer)}</footer>` : ''
      const heading = index === 0 ? 'h1' : 'h2'
      return `<article id="page-${index + 1}"${presentation ? '' : ' tabindex="-1"'} class="sheet${page.layout === 'cover' ? ' cover' : ''}">${header}<${heading}>${escapeHtml(page.title)}</${heading}>${content}${footer}</article>`
    })
    .join('')}</main></div>
${thumbnail ? '' : `<script>${documentScript}</script>`}</body></html>`
}
