import { z } from 'zod'
import type { AssistantDocument } from './assistant-document.js'

// Data-only contract shared by chat clients and workers. A presentation cannot
// specify arbitrary renderers, URLs, callbacks or resource actions.
const label = z.string().trim().min(1).max(120)
const options = z
  .array(label)
  .min(2)
  .max(12)
  .refine((items) => new Set(items).size === items.length)
const field = z
  .strictObject({
    label,
    type: z.enum(['text', 'textarea', 'number', 'date', 'select', 'multi']),
    required: z.boolean().optional(),
    options: options.optional(),
  })
  .refine(
    (f) => (f.type === 'select' || f.type === 'multi') === !!f.options,
    'Only select and multi fields require options',
  )

export const assistantInputZ = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('choice'),
    title: label,
    options,
    multiple: z.boolean().optional(),
  }),
  z.strictObject({
    kind: z.literal('form'),
    title: label,
    fields: z
      .array(field)
      .min(1)
      .max(8)
      .refine(
        (fields) => new Set(fields.map((f) => f.label)).size === fields.length,
        'Use unique field labels',
      ),
  }),
])
export type AssistantInput = z.infer<typeof assistantInputZ>
export const assistantAnswerZ = z.strictObject({
  taskId: z.uuid(),
  values: z
    .array(z.array(z.string().trim().min(1).max(1000)).max(12))
    .min(1)
    .max(8),
})
export type AssistantAnswer = z.infer<typeof assistantAnswerZ>

export function assistantFields(input: AssistantInput): z.infer<typeof field>[] {
  return input.kind === 'form'
    ? input.fields
    : [
        {
          label: input.title,
          type: input.multiple ? 'multi' : 'select',
          options: input.options,
          required: true,
        },
      ]
}

export function validAssistantField(f: z.infer<typeof field>, values: string[]): boolean {
  if (!values.length) return !f.required
  if (f.type !== 'multi' && values.length !== 1) return false
  if (f.options)
    return new Set(values).size === values.length && values.every((v) => f.options!.includes(v))
  const value = values[0]!
  if (f.type === 'date') return z.iso.date().safeParse(value).success
  if (f.type === 'number')
    return /^-?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value) && Number.isFinite(Number(value))
  return value.trim().length > 0 && value.length <= 1000
}

// Produce exactly the same visible message on the client and on the server.
// A submitted value is user text, never an assistant tool invocation.
export function assistantAnswerText(input: AssistantInput, values: string[][]): string | undefined {
  const fields = assistantFields(input)
  if (
    values.length !== fields.length ||
    !values.some((v) => v.length) ||
    !fields.every((f, i) => validAssistantField(f, values[i]!))
  )
    return
  const lines = fields.flatMap((f, i) =>
    values[i]!.length ? [f.label + ' — ' + values[i]!.join(', ')] : [],
  )
  return (input.kind === 'form' ? [input.title, ...lines] : lines).join('\n')
}

const items = z.array(z.string().trim().min(1).max(400)).min(1).max(10)
export const assistantTextBlockZ = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('summary'), title: label, items }),
  z.strictObject({ kind: z.literal('steps'), title: label, items }),
  z.strictObject({
    kind: z.literal('notice'),
    title: label,
    tone: z.enum(['info', 'warning', 'success']),
    text: z.string().trim().min(1).max(700),
  }),
])
export type AssistantBlock =
  | AssistantInput
  | z.infer<typeof assistantTextBlockZ>
  /** The title is the validated .md filename. Content is download-only. */
  | { kind: 'markdown'; title: string; content: string; bytes: number }
  | { kind: 'document'; title: string; document: AssistantDocument }
  | { kind: 'metric'; title: string; value: number; source: string }
  | {
      kind: 'table'
      title: string
      columns: string[]
      rows: (string | number | boolean | null)[][]
      source: string
      partial: boolean
    }
  | {
      kind: 'chart'
      title: string
      style: 'bar' | 'area' | 'line'
      labels: string[]
      series: { label: string; values: (number | null)[] }[]
      source: string
      partial: boolean
    }

export interface AssistantPresentation {
  blocks: AssistantBlock[]
  messages: (
    | { version: '1.0'; createSurface: { surfaceId: string; catalogId: string } }
    | {
        version: '1.0'
        updateComponents: { surfaceId: string; components: Record<string, unknown>[] }
      }
  )[]
}
