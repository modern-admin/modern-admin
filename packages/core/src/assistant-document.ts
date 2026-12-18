import { z } from 'zod'
import { assistantTextBlockZ } from './assistant-presentation.js'

const title = z.string().trim().min(1).max(120)
const text = z.string().trim().min(1).max(4000)
const shortText = z.string().trim().min(1).max(300)
const percent = z.number().min(0).max(100)
const labelList = z.array(shortText).min(1).max(10)
const color = z.string().regex(/^#[0-9a-f]{6}$/i)

export const assistantDocumentTemplates = [
  'executive',
  'analytics',
  'minimal',
  'corporate',
  'dark',
  'editorial',
] as const

// Inline raster assets keep exported files self-contained. SVG and remote URLs
// are deliberately outside the asset schema.
const image = z.strictObject({
  asset: z
    .string()
    .max(512_000)
    .regex(/^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/),
  alt: title,
})

const numberFormat = z.enum(['number', 'percent', 'currency']).optional()
const currency = z
  .string()
  .regex(/^[A-Z]{3}$/)
  .optional()
export const assistantDocumentPercentScale = z
  .enum(['points', 'ratio'])
  .describe('Use points (default for new blocks) for 35 = 35%, or ratio for 0.35 = 35%.')
  .optional()
export const assistantDocumentDataDisplay = {
  numberFormat,
  currency,
  percentScale: assistantDocumentPercentScale,
}

export const assistantDocumentTextZ = z.union([
  assistantTextBlockZ,
  z.strictObject({ kind: z.literal('cover'), title, subtitle: shortText.optional() }),
  z.strictObject({ kind: z.literal('heading'), title }),
  z.strictObject({ kind: z.literal('text'), text }),
  z.strictObject({ kind: z.literal('markdown'), text }),
  z.strictObject({ kind: z.literal('insight'), title, text: shortText }),
  z.strictObject({ kind: z.literal('timeline'), title, items: labelList }),
  z.strictObject({ kind: z.literal('image'), ...image.shape }),
  z.strictObject({
    kind: z.literal('icon'),
    icon: z.enum(['check', 'trend', 'info', 'star']),
    label: title,
  }),
  z.strictObject({ kind: z.literal('divider') }),
  z.strictObject({ kind: z.literal('spacer'), size: z.enum(['sm', 'md', 'lg']) }),
])

const data = { title, source: title }
const comparison = { previousSource: title.optional(), partial: z.boolean().optional() }
export const assistantDocumentDataZ = z.discriminatedUnion('kind', [
  z.strictObject({
    ...data,
    kind: z.literal('metric'),
    ...comparison,
    value: z.number(),
    ...assistantDocumentDataDisplay,
    previous: z.number().optional(),
  }),
  z.strictObject({
    ...data,
    kind: z.literal('comparison'),
    ...comparison,
    value: z.number(),
    previous: z.number(),
    ...assistantDocumentDataDisplay,
  }),
  z.strictObject({
    ...data,
    kind: z.literal('progress'),
    value: percent,
    partial: z.boolean().optional(),
  }),
  z.strictObject({
    ...data,
    kind: z.literal('table'),
    columns: z.array(z.string().min(1).max(128)).min(1).max(10),
    rows: z
      .array(z.array(z.union([z.string().max(300), z.number(), z.boolean(), z.null()])).max(10))
      .max(80),
    partial: z.boolean(),
  }),
  z.strictObject({
    ...data,
    kind: z.literal('chart'),
    style: z.enum(['bar', 'line', 'area']),
    labels: z.array(z.string().max(120)).min(1).max(120),
    series: z
      .array(
        z.strictObject({
          label: z.string().min(1).max(128),
          values: z.array(z.number().nullable()).max(120),
        }),
      )
      .min(1)
      .max(5),
    partial: z.boolean(),
  }),
])

export const assistantDocumentPlacement = {
  span: z.number().int().min(1).max(12).optional(),
  boxed: z.boolean().optional(),
  align: z.enum(['start', 'center', 'end']).optional(),
  textSize: z.enum(['sm', 'md', 'lg']).optional(),
  weight: z.enum(['normal', 'medium', 'bold']).optional(),
}

export const assistantDocumentThemeZ = z.strictObject({
  template: z.enum(assistantDocumentTemplates),
  mode: z.enum(['light', 'dark']).optional(),
  accent: color.optional(),
  background: color.optional(),
  foreground: color.optional(),
  seriesColors: z.array(color).min(1).max(5).optional(),
  density: z.enum(['compact', 'comfortable', 'spacious']).optional(),
  typography: z.enum(['sans', 'serif', 'mono']).optional(),
  corners: z.enum(['square', 'rounded']).optional(),
  gradient: z.boolean().optional(),
})

export const assistantDocumentFields = {
  title,
  theme: assistantDocumentThemeZ,
  header: shortText.optional(),
  footer: shortText.optional(),
  logo: image.optional(),
}

export const assistantDocumentPageFields = {
  title,
  layout: z.enum(['cover', 'content']).optional(),
}

export const assistantDocumentSectionFields = {
  title: title.optional(),
  columns: z.number().int().min(1).max(12).optional(),
}

const blockZ = z.strictObject({
  id: z.uuidv7(),
  ...assistantDocumentPlacement,
  content: z.union([assistantDocumentTextZ, assistantDocumentDataZ]),
})

const pageZ = z.strictObject({
  ...assistantDocumentPageFields,
  sections: z
    .array(
      z.strictObject({
        ...assistantDocumentSectionFields,
        blocks: z.array(blockZ).min(1).max(12),
      }),
    )
    .min(1)
    .max(6),
})

export const assistantDocumentZ = z.strictObject({
  ...assistantDocumentFields,
  version: z.literal(1),
  format: z.enum(['report', 'presentation']),
  pages: z.array(pageZ).min(1).max(24),
})

export type AssistantDocument = z.infer<typeof assistantDocumentZ>
export type AssistantDocumentData = z.infer<typeof assistantDocumentDataZ>
