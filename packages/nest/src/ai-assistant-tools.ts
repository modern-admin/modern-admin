import { Logger } from '@nestjs/common'
import { z } from 'zod/v4'
import {
  type CurrentAdmin,
  type FilterMap,
  filterMapZ,
  ForbiddenError,
  type IDashboardStore,
  type ModernAdmin,
  RecordNotFoundError,
  type RecordJSON,
  type ResourceJSON,
} from '@modern-admin/core'
import { buildDashboardTools } from './ai-dashboard-tools.js'
import type { AssistantPresenter } from './ai-presentation.js'
import type { AiUiAction } from './ai-assistant.types.js'
import type { LlmTool } from './llm-provider.js'

const tool = <TSchema extends z.ZodType, TResult>(definition: {
  description?: string
  inputSchema: TSchema
  execute: (input: z.infer<TSchema>, context?: unknown) => TResult
}): LlmTool => ({
  ...definition,
  // Custom providers can invoke tools directly without the SDK validation step.
  execute: async (raw: unknown, context?: unknown) => {
    const input = definition.inputSchema.safeParse(raw)
    if (!input.success) return { ok: false, error: input.error.message, citations: [] }
    try {
      return await definition.execute(input.data, context)
    } catch (error) {
      // The record may be missing or denied by a dynamic access rule. Neither
      // case should end the chat or send internal access details to the model.
      if (error instanceof ForbiddenError || error instanceof RecordNotFoundError) {
        return { ok: false, error: 'Resource or record unavailable', citations: [] }
      }
      throw error
    }
  },
})

export interface AiAssistantCitation {
  resourceId: string
  recordId?: string
  label: string
}

export interface AiAssistantToolCallTrace {
  toolName: string
  resourceId: string
  action: 'list' | 'show' | 'search'
  summary: string
  citations: AiAssistantCitation[]
}

export interface BuildAiAssistantToolsOptions {
  presenter?: AssistantPresenter
  admin: ModernAdmin
  currentAdmin?: CurrentAdmin
  /** Permission-filtered descriptors for model hints. invoke() still gates every read. */
  catalog?: Map<string, ResourceJSON>
  includeResourceIds?: string[]
  excludeResourceIds?: string[]
  /** Emit verbose server-side diagnostics for tool registration and calls. */
  debug?: boolean
  /** Hard cap on records returned per tool invocation (default 10). */
  maxRecordsPerTool?: number
  /** Hard cap on the number of fields kept per record (default 24). */
  maxFieldsPerRecord?: number
  /**
   * When provided, the `execute_sql` tool is registered and delegates
   * read-only SELECT queries to this function.
   */
  rawQuery?: (sql: string) => Promise<unknown[]>
  /**
   * Enables shared dashboard inspection, source discovery and data previews.
   */
  dashboardStore?: IDashboardStore
  /**
   * Enables editing charts, groups and layouts for dashboard managers.
   * Defaults to read-only.
   */
  dashboardWritable?: boolean
  /** Allow the assistant to open a client-side media generation draft. */
  mediaGenerationAvailable?: boolean
  /**
   * Collector for UI side-effects (navigate / refresh). Tools push into this
   * array; the service surfaces the deduped result via `output.uiActions`.
   */
  uiActions?: AiUiAction[]
}

export interface BuiltAiAssistantTools {
  tools: Record<string, LlmTool>
  /** Resource ids that produced at least one tool. */
  resourceIds: string[]
  /** Tool descriptors for logging, debug UI, and system prompt hints. */
  descriptors: Array<{
    name: string
    resourceId: string
    action: 'list' | 'show' | 'search'
  }>
  /** SQL schema hints derived from the selected resources. */
  sqlResources: AiAssistantSqlResource[]
}

type AiTool = LlmTool

const logger = new Logger('AiAssistantTools')

// Prompts, tool inputs and rows can contain private admin data. Log only timings.
const decorateWithDebugLogging = (name: string, value: AiTool): AiTool => {
  const original = (value as { execute?: (input: unknown, ctx?: unknown) => Promise<unknown> })
    .execute
  if (typeof original !== 'function') return value
  return {
    ...value,
    execute: async (input: unknown, ctx?: unknown): Promise<unknown> => {
      const startedAt = Date.now()
      try {
        const result = await original(input, ctx)
        const elapsed = Date.now() - startedAt
        logger.debug(`tool "${name}" returned in ${elapsed}ms`)
        return result
      } catch (err) {
        const elapsed = Date.now() - startedAt
        logger.error(`tool "${name}" threw after ${elapsed}ms`)
        throw err
      }
    },
  } as AiTool
}

interface RecordSummary {
  id: string
  title: string
  params: Record<string, unknown>
  /** Number of fields dropped because of `maxFieldsPerRecord`. */
  truncatedFields: number
}

const summarizeRecord = (record: RecordJSON, maxFields: number): RecordSummary => {
  const entries = Object.entries(record.params ?? {})
  const truncatedFields = Math.max(0, entries.length - maxFields)
  return {
    id: String(record.id),
    title: String(record.title ?? record.id),
    params: Object.fromEntries(entries.slice(0, maxFields)),
    truncatedFields,
  }
}

export interface AiAssistantSqlColumn {
  name: string
  type: string
  nullable: boolean
  reference: string | null
}

export interface AiAssistantSqlResource {
  resourceId: string
  tableName: string
  columns: AiAssistantSqlColumn[]
}

interface ResourceCandidate {
  resource: ModernAdmin['resources'][number]
  json: ResourceJSON
  resourceId: string
  actionNames: Set<string>
}

const scoreResourceCandidate = (candidate: ResourceCandidate): number => {
  let score = 0
  if (candidate.json.navigation !== null) score += 20
  if (/^[a-z]/.test(candidate.resourceId)) score += 10
  if (candidate.resourceId.includes('-') || candidate.resourceId.includes('_')) score += 2
  return score
}

const pickResourceCandidates = (
  candidates: ResourceCandidate[],
  debug: boolean,
): ResourceCandidate[] => {
  const byDatabaseName = new Map<string, ResourceCandidate[]>()
  for (const candidate of candidates) {
    const key = `${candidate.resource.databaseType()}:${candidate.resource.databaseName()}`
    const list = byDatabaseName.get(key) ?? []
    list.push(candidate)
    byDatabaseName.set(key, list)
  }

  const databaseDeduped: ResourceCandidate[] = []
  for (const [key, list] of byDatabaseName.entries()) {
    list.sort((a, b) => scoreResourceCandidate(b) - scoreResourceCandidate(a))
    const winner = list[0]!
    databaseDeduped.push(winner)
    if (debug && list.length > 1) {
      logger.debug(
        `AI tool database resource collision for "${key}"; selected "${winner.resourceId}", skipped ` +
          list
            .slice(1)
            .map((candidate) => `"${candidate.resourceId}"`)
            .join(', '),
      )
    }
  }

  // The shared query_resource tool accepts exact ids, including non-Latin
  // names and distinct ids that used to normalize to the same tool name.
  return databaseDeduped
}

const buildSqlResource = (candidate: ResourceCandidate): AiAssistantSqlResource => {
  const paths = new Set(candidate.json.properties.map((property) => property.path))
  const columns = candidate.resource
    .properties()
    .filter((property) => property.isStored() && paths.has(property.path()))
    .map((property) => ({
      name: property.path(),
      type: String(property.type()),
      nullable: !property.isRequired(),
      reference: property.reference(),
    }))
  return {
    resourceId: candidate.resourceId,
    tableName: candidate.resource.databaseName(),
    columns,
  }
}

/** Max rows returned by execute_sql to keep token count manageable. */
const SQL_MAX_ROWS = 100

/**
 * Validate that `sql` is a read-only SELECT query.
 * Returns an error string if rejected, null if accepted.
 */
const validateSql = (sql: string): string | null => {
  // Strip single-line comments and collapse whitespace for the prefix check.
  const stripped = sql.replace(/--[^\r\n]*/g, '').trimStart()
  if (!/^select\s/i.test(stripped)) {
    return 'Only SELECT queries are allowed. Received: ' + stripped.slice(0, 40)
  }
  // Reject semicolons that could introduce a second statement.
  // A naive check — sufficient given the model-generated context.
  if (/;\s*\S/.test(stripped)) {
    return 'Multiple statements are not allowed. Use a single SELECT query.'
  }
  return null
}

const normalizeSqlInput = (sql: string): string =>
  sql
    .trim()
    .replace(/^```(?:sql)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim()

const toJsonSafe = (value: unknown): unknown => {
  if (typeof value === 'bigint') return value.toString()
  if (value instanceof Date) return value.toISOString()
  if (Array.isArray(value)) return value.map(toJsonSafe)
  if (!value || typeof value !== 'object') return value
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).map(([key, item]) => [key, toJsonSafe(item)]),
  )
}

const hintSqlError = (message: string, sqlResources: AiAssistantSqlResource[]): string => {
  const relation = /relation "([^"]+)" does not exist/i.exec(message)?.[1]
  const column = /column (?:[a-zA-Z_][a-zA-Z0-9_]*\.)?([a-zA-Z0-9_]+) does not exist/i.exec(
    message,
  )?.[1]
  if (!relation && !column) return 'SQL query failed. Check the query against the available schema.'
  const tables = sqlResources.map((resource) => resource.tableName)
  if (column) {
    const match = sqlResources
      .flatMap((resource) => resource.columns.map((item) => ({ resource, column: item })))
      .find((item) => item.column.name.toLowerCase() === column.toLowerCase())
    if (match && match.column.name !== column) {
      return `Unknown column. Hint: column "${match.column.name}" is case-sensitive in PostgreSQL. Use double quotes, for example "${match.resource.tableName}"."${match.column.name}".`
    }
    return `Unknown column. Hint: PostgreSQL folds unquoted identifiers to lowercase. Use the exact column names from SQL schema hints and wrap camelCase identifiers in double quotes.`
  }
  const resource = sqlResources.find(
    (item) => item.resourceId === relation || item.tableName === relation,
  )
  const hint = resource
    ? `Use table "${resource.tableName}" for resource "${resource.resourceId}".`
    : `Known tables: ${tables.map((table) => `"${table}"`).join(', ')}.`
  return `Unknown relation. Hint: ${hint} SQL must use database table names, not admin resource ids.`
}

export function buildAiAssistantTools({
  presenter,
  admin,
  currentAdmin,
  catalog,
  includeResourceIds,
  excludeResourceIds,
  debug = false,
  maxRecordsPerTool = 10,
  maxFieldsPerRecord = 24,
  rawQuery,
  dashboardStore,
  dashboardWritable = false,
  mediaGenerationAvailable = false,
  uiActions,
}: BuildAiAssistantToolsOptions): BuiltAiAssistantTools {
  const include = includeResourceIds ? new Set(includeResourceIds) : null
  const exclude = excludeResourceIds ? new Set(excludeResourceIds) : null
  const tools: Record<string, AiTool> = {}
  const descriptors: BuiltAiAssistantTools['descriptors'] = []
  const resourceIds: string[] = []
  const sqlResources: AiAssistantSqlResource[] = []
  if (presenter) {
    tools.present_ui = presenter.tool
    tools.write_markdown = presenter.markdownTool
    Object.assign(tools, presenter.documentTools)
  }
  const recordSource = (
    resourceId: string,
    records: RecordSummary[],
    partial: boolean,
    total?: number,
  ) =>
    presenter?.source(
      resourceId,
      records.map((r) => ({ ...r.params, id: r.id })),
      partial,
      total,
    )

  const candidates: ResourceCandidate[] = []
  for (const resource of admin.resources) {
    const json = catalog ? catalog.get(resource.decorate().id) : resource.decorate().toJSON()
    if (!json) continue
    if (include && !include.has(json.id)) continue
    if (exclude?.has(json.id)) continue

    const actionNames = new Set((json.actions ?? []).map((action) => action.name))
    candidates.push({ resource, json, resourceId: json.id, actionNames })
  }

  const allowedActions = new Map<string, Set<'list' | 'show' | 'search'>>()
  for (const candidate of pickResourceCandidates(candidates, debug)) {
    const { resourceId, actionNames } = candidate
    const actions = (['list', 'show', 'search'] as const).filter((action) =>
      actionNames.has(action),
    )
    if (actions.length > 0) {
      allowedActions.set(resourceId, new Set(actions))
      for (const action of actions) descriptors.push({ name: 'query_resource', resourceId, action })
      resourceIds.push(resourceId)
    }
    if (actionNames.has('list')) sqlResources.push(buildSqlResource(candidate))
  }

  // Foreign keys can point at an excluded resource.
  const exposed = new Set(resourceIds)
  for (const resource of sqlResources) {
    for (const column of resource.columns) {
      if (column.reference && !exposed.has(column.reference)) column.reference = null
    }
  }

  // A single parameterized read tool replaces the per-resource
  // list/show/search tools. Collapsing ~3×N tools into one keeps the request
  // payload small: a large tool list combined with the schema-hint system
  // prompt pushes some OpenAI-compatible providers (e.g. API Stock behind
  // Cloudflare) past their gateway timeout. Valid `resourceId`/`action` pairs
  // are advertised in the "Available resources and actions" system-prompt line.
  if (allowedActions.size > 0) {
    tools['describe_resource'] = tool({
      description:
        'Inspect readable field paths, types, choices, references and sorting before filtering a resource.',
      inputSchema: z.object({ resourceId: z.string().min(1) }),
      execute: async ({ resourceId }) => {
        if (
          !allowedActions.get(resourceId)?.has('list') ||
          !(await admin.canAccess(resourceId, 'list', currentAdmin))
        )
          return { error: 'Unavailable resource', citations: [] }
        const resource = admin.findResource(resourceId)
        const json =
          catalog?.get(resourceId) ??
          (await resource.decorate().toJSON({ admin, resource, cache: admin.cache, currentAdmin }))
        return {
          resourceId,
          fields: json.properties.map((p) => ({
            path: p.path,
            type: p.type,
            sortable: p.isSortable,
            reference: p.reference && exposed.has(p.reference) ? p.reference : undefined,
            choices: p.availableValues ?? undefined,
          })),
          citations: [],
        }
      },
    })
    const runList = async (
      resourceId: string,
      opts: {
        page?: number
        perPage?: number
        sortBy?: string
        direction?: 'asc' | 'desc'
        filters?: FilterMap
      },
    ) => {
      if (catalog) {
        const properties = catalog.get(resourceId)!.properties
        if (opts.sortBy && !properties.some((p) => p.path === opts.sortBy && p.isSortable))
          return { error: 'Invalid sort field. Check describe_resource.', citations: [] }
        if (
          Object.keys(opts.filters ?? {}).some((path) => !properties.some((p) => p.path === path))
        )
          return { error: 'Invalid filter field. Check describe_resource.', citations: [] }
      }
      // The core defaults to 20. Fetch the page size that we actually return,
      // otherwise the model skips the tail of each page when asking for the next.
      const perPage = Math.min(opts.perPage ?? maxRecordsPerTool, maxRecordsPerTool, 200)
      const result = (await admin.invoke(
        {
          params: { resourceId, action: 'list' },
          method: 'get',
          query: {
            ...(opts.page !== undefined ? { page: opts.page } : {}),
            perPage,
            ...(opts.sortBy ? { sortBy: opts.sortBy } : {}),
            ...(opts.direction ? { direction: opts.direction } : {}),
            ...(opts.filters ? { filters: opts.filters } : {}),
          },
        },
        currentAdmin,
      )) as { records?: RecordJSON[]; meta?: { total?: number } }
      const records = (result.records ?? [])
        .slice(0, maxRecordsPerTool)
        .map((record) => summarizeRecord(record, maxFieldsPerRecord))
      return {
        resourceId,
        action: 'list' as const,
        ...recordSource(
          resourceId,
          records,
          (opts.page ?? 1) > 1 || records.length < (result.meta?.total ?? 0),
          result.meta?.total,
        ),
        summary: `listed ${records.length} ${resourceId}`,
        page: opts.page ?? 1,
        perPage,
        total: result.meta?.total ?? records.length,
        records,
        citations: records.map((record) => ({
          resourceId,
          recordId: record.id,
          label: record.title,
        })),
      }
    }

    const runShow = async (resourceId: string, recordId: string) => {
      const result = (await admin.invoke(
        { params: { resourceId, recordId, action: 'show' }, method: 'get' },
        currentAdmin,
      )) as { record?: RecordJSON }
      const record = result.record ? summarizeRecord(result.record, maxFieldsPerRecord) : null
      return {
        resourceId,
        action: 'show' as const,
        ...(record ? recordSource(resourceId, [record], false) : {}),
        summary: record
          ? `showed ${resourceId}#${record.id}`
          : `no record returned for ${resourceId}#${recordId}`,
        record,
        citations: record ? [{ resourceId, recordId: record.id, label: record.title }] : [],
      }
    }

    const runSearch = async (
      resourceId: string,
      query: string,
      page = 1,
      perPage = maxRecordsPerTool,
    ) => {
      const result = (await admin.invoke(
        { params: { resourceId, action: 'search', query }, method: 'get' },
        currentAdmin,
      )) as { records?: RecordJSON[] }
      // Core returns a bounded ranked set, so page within that set.
      const matches = result.records ?? []
      const records = matches
        .slice((page - 1) * perPage, page * perPage)
        .map((record) => summarizeRecord(record, maxFieldsPerRecord))
      return {
        resourceId,
        action: 'search' as const,
        ...recordSource(resourceId, records, true),
        page,
        perPage,
        hasMore: page * perPage < matches.length,
        summary: `searched ${resourceId}: ${records.length} results`,
        records,
        citations: records.map((record) => ({
          resourceId,
          recordId: record.id,
          label: record.title,
        })),
      }
    }

    tools['query_resource'] = tool({
      description:
        'Read records from an admin resource. Set `resourceId` to one of the resources named in ' +
        'the "Available resources and actions" line and `action` to one it supports:\n' +
        '- action="list": page, sort, and exact-match filter records;\n' +
        '- action="show": fetch one record (requires `recordId`);\n' +
        '- action="search": page through the top matches (requires `query`). Use page and perPage while hasMore is true. Search does not give an exact count.',
      inputSchema: z.object({
        resourceId: z
          .string()
          .min(1)
          .describe('Resource id from "Available resources and actions"'),
        action: z.enum(['list', 'show', 'search']),
        recordId: z.string().optional().describe('Record primary key; required when action="show"'),
        query: z.string().optional().describe('Free-text query; required when action="search"'),
        page: z.number().int().positive().optional(),
        perPage: z.number().int().positive().max(maxRecordsPerTool).optional(),
        sortBy: z.string().optional(),
        direction: z.enum(['asc', 'desc']).optional(),
        filters: filterMapZ.optional(),
      }),
      execute: async ({
        resourceId,
        action,
        recordId,
        query,
        page,
        perPage,
        sortBy,
        direction,
        filters,
      }) => {
        const allowed = allowedActions.get(resourceId)
        if (!allowed) {
          return {
            error: `Unknown resource "${resourceId}". Use one from "Available resources and actions".`,
            citations: [],
          }
        }
        if (!allowed.has(action)) {
          return {
            error: `Resource "${resourceId}" does not support action "${action}". Supported: ${[...allowed].join(', ')}.`,
            citations: [],
          }
        }
        if (action === 'show') {
          if (!recordId) return { error: 'action="show" requires "recordId".', citations: [] }
          return runShow(resourceId, recordId)
        }
        if (action === 'search') {
          if (!query?.trim()) return { error: 'action="search" requires "query".', citations: [] }
          return runSearch(resourceId, query, page, perPage)
        }
        return runList(resourceId, { page, perPage, sortBy, direction, filters })
      },
    })
  }

  if (rawQuery) {
    tools['execute_sql'] = tool({
      description:
        'Execute a read-only SQL SELECT query against the host database. ' +
        'Use this for aggregation (COUNT, SUM, AVG), grouping (GROUP BY), ' +
        'sorting (ORDER BY), and JOINs across tables that individual ' +
        'list/show tools cannot express in a single call. ' +
        'Only SELECT queries are permitted. Results are capped at ' +
        SQL_MAX_ROWS +
        ' rows.',
      inputSchema: z.object({
        query: z
          .string()
          .min(1)
          .describe(
            'A SQL SELECT query using database table names from the SQL schema hints. No INSERT, UPDATE, DELETE, DROP, or multiple statements.',
          ),
      }),
      execute: async ({ query }) => {
        const normalizedQuery = normalizeSqlInput(query)
        const err = validateSql(normalizedQuery)
        if (err) {
          logger.warn('execute_sql rejected query')
          return { error: err, rows: [], citations: [] }
        }
        try {
          const rows = await rawQuery(normalizedQuery)
          const truncated = rows.slice(0, SQL_MAX_ROWS).map(toJsonSafe)
          return {
            ...(truncated.every(
              (row): row is Record<string, unknown> =>
                !!row && typeof row === 'object' && !Array.isArray(row),
            )
              ? presenter?.source('SQL', truncated, rows.length > truncated.length)
              : {}),
            rows: truncated,
            rowCount: truncated.length,
            truncated: rows.length > SQL_MAX_ROWS,
            citations: [],
          }
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error)
          const hinted = hintSqlError(message, sqlResources)
          logger.warn('execute_sql failed')
          return { error: hinted, rows: [], citations: [] }
        }
      },
    })
    descriptors.push({ name: 'execute_sql', resourceId: '__sql__', action: 'list' })
  }

  if (dashboardStore) {
    Object.assign(
      tools,
      buildDashboardTools({
        presenter,
        admin,
        currentAdmin,
        dashboardStore,
        dashboardWritable,
        uiActions,
        resourceIds: new Set(
          candidates
            .filter(({ actionNames }) => actionNames.has('list'))
            .map(({ resourceId }) => resourceId),
        ),
      }),
    )
  }

  // ─── Navigation tool ──────────────────────────────────────────────────
  // Always registered when uiActions collector is available. Lets the AI
  // ask the frontend to navigate the user to a safe, read-only page.
  if (uiActions) {
    const navigateRouteZ = z.discriminatedUnion('name', [
      z.object({ name: z.literal('home') }),
      z.object({ name: z.literal('audit-log') }),
      z.object({
        name: z.literal('list'),
        resourceId: z.string().min(1).describe('Resource id from the resources list'),
      }),
      z.object({
        name: z.literal('show'),
        resourceId: z.string().min(1).describe('Resource id from the resources list'),
        recordId: z.string().min(1).describe('Record primary key'),
      }),
      z.object({
        name: z.literal('settings'),
        section: z.string().min(1).optional().describe('Optional settings section id'),
      }),
    ])

    tools['navigate_to'] = tool({
      description:
        'Navigate the user to a different admin page. Use this when the user asks to "open", "go to", or "show me" a specific record, the audit log, or settings. ' +
        'Strictly read-only navigation: no edit / new / delete targets. ' +
        'Use exact resource and record ids. Access is checked before navigating.',
      inputSchema: z.object({
        route: navigateRouteZ.describe('Target route. Mirrors the safe subset of admin pages.'),
      }),
      execute: async ({ route }) => {
        if (route.name === 'list' || route.name === 'show') {
          if (!allowedActions.get(route.resourceId)?.has(route.name)) {
            return { ok: false, error: 'Unavailable navigation target', citations: [] }
          }
          // Record-level access must be checked with the record hydrated.
          if (route.name === 'show') {
            const result = await admin.invoke(
              {
                params: { resourceId: route.resourceId, action: 'show', recordId: route.recordId },
                method: 'get',
              },
              currentAdmin,
            )
            if (!result.record) return { ok: false, error: 'Record unavailable', citations: [] }
          } else if (!(await admin.canAccess(route.resourceId, 'list', currentAdmin))) {
            return { ok: false, error: 'Unavailable navigation target', citations: [] }
          }
        }
        uiActions.push({ kind: 'navigate', route })
        return { ok: true, route, citations: [] }
      },
    })
    descriptors.push({ name: 'navigate_to', resourceId: '__ui__', action: 'list' })

    if (mediaGenerationAvailable) {
      tools['draft_media_generation'] = tool({
        description:
          'Open a client-side media generation draft with a prompt. This never starts a paid request; the user must review the model, confirm the cost, and submit it in the UI.',
        inputSchema: z.object({
          prompt: z
            .string()
            .min(1)
            .max(10_000)
            .describe('Prompt to prefill in the media generation form'),
          mediaType: z
            .enum(['image', 'video', 'music'])
            .optional()
            .describe('Preferred output type. Defaults to image.'),
        }),
        execute: async ({ prompt, mediaType }) => {
          uiActions.push({
            kind: 'open-media-generation',
            prompt,
            ...(mediaType ? { mediaType } : {}),
          })
          return {
            ok: true,
            draftOpened: true,
            paidRequestStarted: false,
            citations: [],
          }
        },
      })
      descriptors.push({
        name: 'draft_media_generation',
        resourceId: '__media_generation__',
        action: 'list',
      })
    }
  }

  // ─── Debug instrumentation ────────────────────────────────────────────
  if (debug) {
    for (const name of Object.keys(tools)) {
      tools[name] = decorateWithDebugLogging(name, tools[name]!)
    }
  }

  return { tools, resourceIds, descriptors, sqlResources }
}
