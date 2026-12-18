import {
  assistantInputZ,
  assistantTextBlockZ,
  uuidv7,
  type AssistantBlock,
  type AssistantPresentation,
} from '@modern-admin/core'
import { z } from 'zod'
import type { LlmTool } from './llm-provider.js'
import {
  assistantDataRequestZ,
  materializeAssistantData,
  cell,
  scalar,
  type AssistantDataSource,
} from './ai-presentation-data.js'
import { buildDocumentTools, type ReadAssistantDocument } from './ai-document-tools.js'

const column = z.string().min(1).max(128)
const maxMarkdownMiB = 10
const maxMarkdownBytes = maxMarkdownMiB * 1024 * 1024
const markdownZ = z.strictObject({
  filename: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .describe('A short filename ending in .md, without a path'),
  content: z
    .string()
    .min(1)
    .max(maxMarkdownBytes)
    .refine(
      (text) => text.trim().length > 0 && !text.includes('\0'),
      'Provide non-empty Markdown text without null characters',
    )
    .describe('Markdown document, without an enclosing code fence'),
  table: z
    .strictObject({
      sourceId: z.uuid(),
      columns: z.array(column).min(1).max(8),
    })
    .optional()
    .describe('Append a table from a complete query result in this turn'),
})
const requestZ = z.strictObject({
  blocks: z
    .array(z.union([assistantInputZ, assistantTextBlockZ, assistantDataRequestZ]))
    .min(1)
    .max(8),
})
const failure = (error: string) => ({ ok: false, error, citations: [] })
function markdownFilename(name: string) {
  const stem = name.normalize('NFC').replace(/\.md$/i, '').trim()
  if (
    !/^[\p{L}\p{N}_-][\p{L}\p{M}\p{N}_(). -]*$/u.test(stem) ||
    stem.endsWith('.') ||
    /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(stem) ||
    Buffer.byteLength(stem) > 250
  )
    return
  return stem + '.md'
}

// Keep record values literal inside the Markdown table, including pipes,
// newlines, links and angle brackets from user-controlled data.
function markdownRow(values: unknown[]) {
  const cells = values.map((value) =>
    String(value ?? '')
      .replace(/[\r\n]+/g, ' ')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/[\\|[\]*_~`]/g, '\\$&'),
  )
  return '| ' + cells.join(' | ') + ' |'
}

// Deliberately local to one model turn. Only selected cells survive into chat
// history. The model cannot supply raw chart points, render HTML or define A2UI actions.
export class AssistantPresenter {
  private readonly sources = new Map<string, AssistantDataSource>()
  private readonly blocks: AssistantBlock[] = []
  private markdownBytes = 0
  readonly documentTools: Record<string, LlmTool>

  constructor(readDocument?: ReadAssistantDocument) {
    this.documentTools = buildDocumentTools(
      (id) => this.sources.get(id),
      (document) => {
        if (this.blocks.some((block) => block.kind === 'document')) return false
        this.blocks.push({ kind: 'document', title: document.title, document })
        return true
      },
      readDocument,
    )
  }

  source(name: string, rows: Record<string, unknown>[], partial = false, total?: number) {
    const sourceId = uuidv7()
    const sample = rows.slice(0, 120)
    const columns = [
      ...new Set(sample.flatMap((row) => Object.keys(row).filter((k) => scalar(row[k])))),
    ]
    this.sources.set(sourceId, {
      name,
      rows: sample,
      total,
      partial: partial || sample.length < rows.length,
    })
    return { sourceId, columns }
  }
  readonly markdownTool: LlmTool = {
    description: `Attach a downloadable UTF-8 Markdown document to this chat reply. Use for reports, notes and plans. No server filesystem access. Use distinct filenames. Files share the 8 card and ${maxMarkdownMiB} MiB Markdown limits per reply. Never include secrets.`,
    inputSchema: markdownZ,
    execute: async (raw: unknown) => {
      const parsed = markdownZ.safeParse(raw)
      if (!parsed.success) return failure(parsed.error.message.slice(0, 500))
      if (this.blocks.filter((block) => block.kind !== 'document').length >= 8)
        return failure('At most eight blocks per turn.')
      const { filename, table } = parsed.data
      const title = markdownFilename(filename)
      if (!title)
        return failure(
          'Use a short filename with letters, digits, spaces, underscores or hyphens and .md',
        )
      if (
        this.blocks.some(
          (b) => b.kind === 'markdown' && b.title.toLowerCase() === title.toLowerCase(),
        )
      )
        return failure('This filename is already attached.')

      let content = parsed.data.content
      const remaining = maxMarkdownBytes - this.markdownBytes
      const tooLarge = () =>
        failure(
          `Shorten the report. Markdown files must total at most ${maxMarkdownMiB} MiB per reply.`,
        )
      let bytes = Buffer.byteLength(content)
      if (bytes > remaining) return tooLarge()
      if (table) {
        const data = this.sources.get(table.sourceId)
        if (!data || !data.rows.length || data.partial)
          return failure(
            'Use a complete, non-empty query from this turn. Narrow the query or omit the table.',
          )
        const { columns } = table
        if (
          new Set(columns).size !== columns.length ||
          columns.some(
            (name) =>
              !data.rows.some((row) => scalar(cell(row, name))) ||
              data.rows.some((row) => cell(row, name) != null && !scalar(cell(row, name))),
          )
        )
          return failure('Use distinct scalar columns returned by the query.')
        const header =
          '\n\n' + markdownRow(columns) + '\n' + markdownRow(columns.map(() => '---')) + '\n'
        content += header
        bytes += Buffer.byteLength(header)
        for (const row of data.rows) {
          const values = columns.map((name) => cell(row, name))
          if (values.some((value) => typeof value === 'string' && value.length > remaining - bytes))
            return tooLarge()
          const line = markdownRow(values) + '\n'
          bytes += Buffer.byteLength(line)
          if (bytes > remaining) return tooLarge()
          content += line
        }
      }
      this.markdownBytes += bytes
      this.blocks.push({ kind: 'markdown', title, content, bytes })
      return { ok: true, filename: title, bytes, citations: [] }
    },
  }
  readonly tool: LlmTool = {
    description:
      'Present A2UI cards in chat. Combine up to 8 blocks in order. Use choice for options, form for several inputs (select/multi require options), summary for highlights, steps for a plan and notice for advice. Use only one form or choice per turn. For charts, tables and metrics use sourceId and exact columns from query_resource, query_series or execute_sql. Never request credentials. No record mutations.',
    inputSchema: requestZ,
    execute: async (raw: unknown) => {
      const parsed = requestZ.safeParse(raw)
      if (!parsed.success) return failure(parsed.error.message.slice(0, 500))
      const next: AssistantBlock[] = []
      for (const block of parsed.data.blocks) {
        if (!('sourceId' in block)) {
          next.push(block)
          continue
        }
        const data = this.sources.get(block.sourceId)
        if (!data) return failure('Unknown sourceId. Run the query first in this turn.')
        const result = materializeAssistantData(block, data)
        if (!result)
          return failure(
            'Check rows and columns. Charts require labels and numeric values. Only list queries have a total.',
          )
        next.push(result)
      }
      const all = [...this.blocks.filter((block) => block.kind !== 'document'), ...next]
      if (all.length > 8 || all.filter((b) => b.kind === 'form' || b.kind === 'choice').length > 1)
        return failure('At most eight blocks and one interactive prompt per turn.')
      this.blocks.push(...next)
      return { ok: true, displayed: next.map((b) => b.kind), citations: [] }
    },
  }

  finish(surfaceId: string): AssistantPresentation | undefined {
    if (!this.blocks.length) return
    // A2UI component names are local identifiers within a task's surface.
    const nodes = this.blocks.map((block, index) => ({
      id: 'block' + index,
      component: block.kind,
      ...(block.kind === 'form' || block.kind === 'choice'
        ? { reply: { event: { name: 'reply' } } }
        : {}),
    }))
    return {
      blocks: [...this.blocks],
      messages: [
        {
          version: '1.0',
          createSurface: {
            surfaceId,
            catalogId: this.blocks.some((block) => block.kind === 'document')
              ? 'https://modern-admin.dev/a2ui/documents/v1.json'
              : 'https://modern-admin.dev/a2ui/assistant/v1.json',
          },
        },
        {
          version: '1.0',
          updateComponents: {
            surfaceId,
            components: [
              { id: 'root', component: 'AssistantStack', children: nodes.map((n) => n.id) },
              ...nodes,
            ],
          },
        },
      ],
    }
  }
}
