import { AnalyticsScheduler } from './analytics-scheduler.js'
import {
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  PreconditionFailedException,
  ServiceUnavailableException,
} from '@nestjs/common'
import { InjectQueue } from '@nestjs/bullmq'
import type { Queue } from 'bullmq'
import {
  type AiTask,
  type CurrentAdmin,
  dashboardBlobZ,
  EMPTY_DASHBOARD,
  type IAiTaskStore,
  type IConfigStore,
  type IDashboardStore,
  type ModernAdmin,
  permissionsAllow,
} from '@modern-admin/core'
import { MODERN_ADMIN, MODERN_ADMIN_OPTIONS } from './tokens.js'
import type { ModernAdminModuleOptions } from './module.js'
import { defaultLlmProvider, type ILlmProvider } from './llm-provider.js'
import { translateServerMessage as translate } from './server-i18n.js'
import {
  type AiAssistantCitation,
  type AiAssistantSqlResource,
  buildAiAssistantTools,
} from './ai-assistant-tools.js'
import { AI_ASSISTANT_CHAT_JOB, AI_ASSISTANT_QUEUE } from './ai-assistant.constants.js'
import type {
  AiAssistantChatJobData,
  AiAssistantChatMessageInput,
  AiAssistantTaskOutput,
  IAiAssistantQueueDispatcher,
  AiClientContext,
  AiUiAction,
} from './ai-assistant.types.js'

export interface AiAssistantStoredSettings {
  enabled?: boolean
  provider?: string
  model?: string
  apiKey?: string
  systemPrompt?: string
}

export interface AiAssistantPublicSettings {
  enabled: boolean
  configured: boolean
  provider: string
  providerName: string
  apiKeyUrl: string | null
  model: string
  maskedApiKey: string | null
  systemPrompt: string
  canManage: boolean
  canChat: boolean
  readOnly: boolean
}

export interface AiAssistantChatHistoryItem {
  conversationId: string
  taskId: string
  title: string
  status: AiTask['status']
  updatedAt: string
}

export const AI_ASSISTANT_SETTINGS_KEY = 'modern-admin.ai-assistant'
const SETTINGS_KEY = AI_ASSISTANT_SETTINGS_KEY

/**
 * Synthetic resource id used to gate the AI assistant's `execute_sql`
 * tool through the same role-permission matrix as everything else. A
 * role grants raw SQL access by listing `'execute'` (or `'*'`) under
 * this key, e.g. `{ '__sql__': ['execute'] }`. Wildcard role grants
 * (`{ '*': ['*'] }`, used by the seeded `admin` role) match it for
 * free; least-privilege roles must opt in explicitly.
 *
 * Kept out of `BUILT_IN_ACTIONS` and out of any real resource id so it
 * cannot collide with a user-defined resource.
 */
export const AI_SQL_PERMISSION_RESOURCE = '__sql__'
export const AI_SQL_PERMISSION_ACTION = 'execute'

const isTruthyEnv = (value: string | undefined): boolean =>
  value !== undefined && ['1', 'true', 'yes', 'on', 'debug'].includes(value.toLowerCase())

/** Trim a `CurrentAdmin` to the fields we actually need on the worker side. */
const minimizeCurrentAdmin = (current?: CurrentAdmin): CurrentAdmin | undefined => {
  if (!current) return undefined
  const minimal: CurrentAdmin = {} as CurrentAdmin
  if (current.id !== undefined) (minimal as { id?: unknown }).id = current.id
  if (current.role !== undefined) (minimal as { role?: unknown }).role = current.role
  if (current.email !== undefined) (minimal as { email?: unknown }).email = current.email
  return minimal
}

@Injectable()
export class AiAssistantService {
  private readonly logger = new Logger(AiAssistantService.name)

  constructor(
    @Inject(MODERN_ADMIN) private readonly admin: ModernAdmin,
    @Inject(MODERN_ADMIN_OPTIONS) private readonly options: ModernAdminModuleOptions,
    @Optional() @InjectQueue(AI_ASSISTANT_QUEUE) private readonly queue?: Queue,
    @Optional() @Inject(AnalyticsScheduler) private readonly analytics?: AnalyticsScheduler,
  ) {}

  private get llmProvider(): ILlmProvider {
    return this.options.aiAssistant?.provider ?? defaultLlmProvider
  }

  async getSettings(currentAdmin?: CurrentAdmin): Promise<AiAssistantPublicSettings> {
    const settings = await this.loadSettings()
    return this.toPublicSettings(settings, currentAdmin)
  }

  async updateSettings(
    input: { enabled: boolean; model: string; apiKey?: string; systemPrompt?: string },
    currentAdmin?: CurrentAdmin,
  ): Promise<AiAssistantPublicSettings> {
    this.assertManageAllowed(currentAdmin)
    const current = await this.loadSettings()
    const next: AiAssistantStoredSettings = {
      enabled: input.enabled,
      provider: this.llmProvider.id,
      model: input.model,
      apiKey:
        input.apiKey !== undefined
          ? input.apiKey.trim() || current.apiKey || ''
          : (current.apiKey ?? ''),
      systemPrompt:
        input.systemPrompt !== undefined ? input.systemPrompt.trim() : (current.systemPrompt ?? ''),
    }
    await this.requireConfigStore().set('global', null, SETTINGS_KEY, next)
    return this.toPublicSettings(next, currentAdmin)
  }

  async enqueueChat(
    messages: AiAssistantChatMessageInput[],
    currentAdmin?: CurrentAdmin,
    requestId?: string,
    locale?: string,
    conversationId?: string,
    clientContext?: AiClientContext,
  ): Promise<{ taskId: string; status: AiTask['status'] }> {
    this.assertChatAllowed(currentAdmin)
    const settings = await this.loadSettings()
    if (!settings.enabled) {
      throw new ForbiddenException('AI assistant is disabled')
    }
    if (!this.llmProvider.isConfigured(settings.apiKey)) {
      throw new PreconditionFailedException(
        translate(
          locale,
          'aiAssistant:error.providerNotConfigured',
          undefined,
          this.options.serverLocales,
        ),
      )
    }
    const minimalAdmin = minimizeCurrentAdmin(currentAdmin)
    const taskStore = this.requireTaskStore()
    const userId = currentAdmin?.id ? String(currentAdmin.id) : undefined
    if (requestId) {
      const existing = await this.findExistingChatTask(taskStore, requestId, userId)
      if (existing) {
        if (this.isDebugEnabled()) {
          this.logger.debug(
            `Reusing AI assistant task ${existing.id} for duplicate request ${requestId}`,
          )
        }
        return { taskId: existing.id, status: existing.status }
      }
    }
    const task = await taskStore.enqueue({
      kind: 'assistant-chat',
      userId,
      input: {
        messages,
        ...(requestId ? { requestId } : {}),
        ...(conversationId ? { conversationId } : {}),
        ...(locale ? { locale } : {}),
        ...(minimalAdmin ? { currentAdmin: minimalAdmin } : {}),
        ...(clientContext ? { clientContext } : {}),
      },
    })
    await taskStore.appendEvent(task.id, 'queued', { queuedAt: new Date().toISOString() })
    await this.enqueueJob(
      {
        taskId: task.id,
        messages,
        ...(requestId ? { requestId } : {}),
        ...(conversationId ? { conversationId } : {}),
        ...(locale ? { locale } : {}),
        ...(minimalAdmin ? { currentAdmin: minimalAdmin } : {}),
        ...(clientContext ? { clientContext } : {}),
      } satisfies AiAssistantChatJobData,
      {
        attempts: this.options.aiAssistant?.queue?.attempts ?? 1,
        backoffMs: this.options.aiAssistant?.queue?.backoffMs ?? 1000,
        removeOnComplete: this.options.aiAssistant?.queue?.removeOnComplete ?? 100,
        removeOnFail: this.options.aiAssistant?.queue?.removeOnFail ?? 500,
      },
      locale,
    )
    return { taskId: task.id, status: task.status }
  }

  async listChatHistory(currentAdmin?: CurrentAdmin): Promise<AiAssistantChatHistoryItem[]> {
    this.assertChatAllowed(currentAdmin)
    const userId = currentAdmin?.id ? String(currentAdmin.id) : undefined
    if (!userId && !this.canManage(currentAdmin)) {
      throw new ForbiddenException('You are not allowed to inspect AI assistant history')
    }
    const tasks = await this.requireTaskStore().list({
      kind: 'assistant-chat',
      ...(userId ? { userId } : {}),
      limit: 100,
    })
    const grouped = new Map<string, AiTask>()
    for (const task of tasks) {
      const conversationId =
        typeof task.input?.conversationId === 'string' ? task.input.conversationId : task.id
      const current = grouped.get(conversationId)
      if (!current || task.updatedAt > current.updatedAt) grouped.set(conversationId, task)
    }
    return [...grouped.entries()]
      .map(([conversationId, task]) => ({
        conversationId,
        taskId: task.id,
        title: titleFromTask(task),
        status: task.status,
        updatedAt: task.updatedAt,
      }))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, 20)
  }

  async getTask(taskId: string, currentAdmin?: CurrentAdmin): Promise<AiTask> {
    const task = await this.requireTaskStore().get(taskId)
    if (!task) throw new NotFoundException(`AI task not found: ${taskId}`)
    const currentUserId = currentAdmin?.id ? String(currentAdmin.id) : undefined
    if (task.userId && task.userId !== currentUserId && !this.canManage(currentAdmin)) {
      throw new ForbiddenException('You are not allowed to inspect this AI task')
    }
    return task
  }

  async runChatJob(data: AiAssistantChatJobData): Promise<AiAssistantTaskOutput> {
    const taskStore = this.requireTaskStore()
    const debug = this.isDebugEnabled()
    if (debug) {
      this.logger.debug(
        `Starting AI assistant task ${data.taskId}; messages=${data.messages.length}`,
      )
    }
    await taskStore.updateStatus(data.taskId, { status: 'running', progress: 10 })
    const settings = await this.loadSettings()
    if (!settings.enabled) {
      throw new ForbiddenException('AI assistant is disabled')
    }
    if (!this.llmProvider.isConfigured(settings.apiKey)) {
      throw new PreconditionFailedException(
        translate(
          data.locale,
          'aiAssistant:error.providerNotConfigured',
          undefined,
          this.options.serverLocales,
        ),
      )
    }

    // Build a thin dashboard store backed by the global configStore so the AI
    // can create / update / delete charts on the shared dashboard.
    let dashboardStore: IDashboardStore | undefined
    if (this.options.configStore) {
      const configStore = this.options.configStore
      dashboardStore = {
        async load() {
          const raw = await configStore.get('global', null, 'dashboard:v1')
          const parsed = dashboardBlobZ.safeParse(raw)
          return parsed.success ? parsed.data : EMPTY_DASHBOARD
        },
        save: async (_userId, blob) => {
          await configStore.set('global', null, 'dashboard:v1', blob)
          this.analytics?.dashboardSaved(blob.charts)
        },
      }
    }

    // Collector that tools push into; surfaced to the FE in `output.uiActions`
    // so the widget can navigate / refresh in response to AI side-effects.
    const uiActions: AiUiAction[] = []

    // Per-request gate on `execute_sql`. The host wires `rawQuery` once
    // at module-config level, but whether THIS admin's role is allowed
    // to use it depends on the role-permission matrix — checked here so
    // a less-privileged role chatting with the AI cannot bypass per-
    // resource gates by going straight to SQL.
    const rawQueryForRequest = await this.resolveRawQueryForRequest(data.currentAdmin, debug)

    const built = buildAiAssistantTools({
      admin: this.admin,
      currentAdmin: data.currentAdmin,
      includeResourceIds: this.options.aiAssistant?.includeResourceIds,
      excludeResourceIds: this.options.aiAssistant?.excludeResourceIds,
      maxRecordsPerTool: this.options.aiAssistant?.maxRecordsPerTool ?? 10,
      debug,
      ...(rawQueryForRequest ? { rawQuery: rawQueryForRequest } : {}),
      ...(dashboardStore ? { dashboardStore } : {}),
      // Only admins with a dashboard-manage role get the write tools; the
      // read tool is always available when a dashboardStore is wired. Mirrors
      // the DashboardController PUT gate so the assistant can't overwrite the
      // shared global dashboard for a viewer who couldn't do it via REST.
      dashboardWritable: this.canManageDashboard(data.currentAdmin),
      mediaGenerationAvailable: this.canDraftMedia(data.currentAdmin),
      uiActions,
    })

    if (debug) {
      this.logger.debug(
        `AI assistant task ${data.taskId} built ${Object.keys(built.tools).length} tool(s): ` +
          Object.keys(built.tools).join(', '),
      )
      await taskStore.appendEvent(data.taskId, 'log', {
        level: 'debug',
        message: 'AI assistant tools built',
        toolNames: Object.keys(built.tools),
        sqlTables: built.sqlResources.map((resource) => ({
          resourceId: resource.resourceId,
          tableName: resource.tableName,
          columnCount: resource.columns.length,
        })),
      })
    }

    await taskStore.appendEvent(data.taskId, 'started', {
      startedAt: new Date().toISOString(),
      toolCount: Object.keys(built.tools).length,
      resourceIds: built.resourceIds,
    })
    await taskStore.updateStatus(data.taskId, { status: 'running', progress: 30 })

    const systemPrompt = this.buildSystemPrompt(
      settings,
      built.descriptors,
      built.sqlResources,
      Boolean(rawQueryForRequest),
      data.clientContext,
    )
    const promptMessages = data.messages.map((message) => ({
      role: message.role,
      content: message.content,
    }))
    if (debug) {
      this.logger.debug(
        `AI assistant task ${data.taskId} prompt → ` +
          `model=${settings.model ?? this.llmProvider.defaultModel} ` +
          `system=${JSON.stringify(systemPrompt)} ` +
          `messages=${JSON.stringify(promptMessages)}`,
      )
    }

    try {
      const result = await this.llmProvider.generate({
        apiKey: settings.apiKey,
        model: settings.model ?? this.llmProvider.defaultModel,
        system: systemPrompt,
        messages: promptMessages,
        tools: built.tools,
        maxSteps: this.options.aiAssistant?.maxSteps ?? 8,
        appName: this.options.aiAssistant?.appName ?? 'Modern Admin',
        ...(this.options.aiAssistant?.appUrl ? { appUrl: this.options.aiAssistant.appUrl } : {}),
        ...(data.locale ? { locale: data.locale } : {}),
        ...(this.options.serverLocales ? { serverLocales: this.options.serverLocales } : {}),
      })

      if (debug) {
        this.logger.debug(
          `AI assistant task ${data.taskId} completed generation; ` +
            `toolCalls=${result.toolCalls.length}, textLength=${result.text.length}`,
        )
      }
      const citations = result.toolResults.flatMap((toolResult) => {
        const value = toolResult.output as { citations?: AiAssistantCitation[] } | undefined
        return value?.citations ?? []
      })
      const output: AiAssistantTaskOutput = {
        text:
          result.text.trim() ||
          summarizeToolResults(result.toolResults, data.locale, this.options.serverLocales),
        citations: dedupeCitations(citations),
        toolCalls: result.toolCalls,
        uiActions: dedupeUiActions(uiActions),
      }
      await taskStore.appendEvent(data.taskId, 'result', output)
      await taskStore.updateStatus(data.taskId, {
        status: 'succeeded',
        progress: 100,
        output,
      })
      return output
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      if (debug) {
        this.logger.error(
          `AI assistant task ${data.taskId} failed: ${message}`,
          error instanceof Error ? error.stack : undefined,
        )
      }
      await taskStore.appendEvent(data.taskId, 'error', { message })
      await taskStore.updateStatus(data.taskId, {
        status: 'failed',
        error: message,
      })
      throw error
    }
  }

  private async enqueueJob(
    data: AiAssistantChatJobData,
    options: Parameters<IAiAssistantQueueDispatcher['enqueue']>[1],
    locale?: string,
  ): Promise<void> {
    const dispatcher = this.options.aiAssistant?.queue?.dispatcher
    if (dispatcher) {
      await dispatcher.enqueue(data, options)
      return
    }
    if (!this.queue) {
      throw new ServiceUnavailableException(
        translate(
          locale,
          'aiAssistant:error.queueNotConfigured',
          undefined,
          this.options.serverLocales,
        ),
      )
    }
    await this.queue.add(AI_ASSISTANT_CHAT_JOB, data, {
      attempts: options.attempts,
      backoff: { type: 'exponential', delay: options.backoffMs },
      removeOnComplete: options.removeOnComplete,
      removeOnFail: options.removeOnFail,
    })
  }

  private requireTaskStore() {
    const store = this.options.aiTaskStore
    if (!store) throw new ServiceUnavailableException('AI assistant task store is not configured')
    return store
  }

  private async findExistingChatTask(
    taskStore: IAiTaskStore,
    requestId: string,
    userId: string | undefined,
  ): Promise<AiTask | null> {
    const tasks = await taskStore.list({
      kind: 'assistant-chat',
      ...(userId ? { userId } : {}),
      status: ['pending', 'running', 'succeeded'],
      limit: 20,
    })
    return tasks.find((task) => task.input?.requestId === requestId) ?? null
  }

  private async loadSettings(): Promise<AiAssistantStoredSettings> {
    const envApiKey = this.options.aiAssistant?.apiKey?.trim() ?? ''
    const defaults: AiAssistantStoredSettings = {
      enabled: this.options.aiAssistant?.enabled ?? true,
      provider: this.llmProvider.id,
      model: this.options.aiAssistant?.defaultModel ?? this.llmProvider.defaultModel,
      apiKey: envApiKey,
      systemPrompt: this.options.aiAssistant?.systemPrompt ?? '',
    }
    const raw = await this.requireConfigStore().get('global', null, SETTINGS_KEY)
    if (!raw || typeof raw !== 'object') return defaults
    const stored = raw as AiAssistantStoredSettings
    const matchesProvider = stored.provider === this.llmProvider.id
    return {
      enabled: stored.enabled ?? defaults.enabled,
      provider: this.llmProvider.id,
      // A key saved for another provider must never be sent to the current
      // provider. Models are provider-specific too, so reset both together.
      model: matchesProvider ? (stored.model ?? defaults.model) : defaults.model,
      apiKey: matchesProvider ? stored.apiKey?.trim() || envApiKey : envApiKey,
      systemPrompt: stored.systemPrompt ?? defaults.systemPrompt,
    }
  }

  private requireConfigStore(): IConfigStore {
    const store = this.options.configStore
    if (!store) throw new ServiceUnavailableException('AI assistant config store is not configured')
    return store
  }

  private toPublicSettings(
    settings: AiAssistantStoredSettings,
    currentAdmin?: CurrentAdmin,
  ): AiAssistantPublicSettings {
    const apiKey = settings.apiKey?.trim() ?? ''
    return {
      enabled: settings.enabled ?? true,
      configured: this.llmProvider.isConfigured(apiKey),
      provider: this.llmProvider.id,
      providerName: this.llmProvider.displayName ?? this.llmProvider.id,
      apiKeyUrl: this.llmProvider.apiKeyUrl ?? null,
      model:
        settings.model ?? this.options.aiAssistant?.defaultModel ?? this.llmProvider.defaultModel,
      maskedApiKey: apiKey ? this.maskApiKey(apiKey) : null,
      systemPrompt: settings.systemPrompt ?? '',
      canManage: this.canManage(currentAdmin),
      canChat: this.isChatAllowed(currentAdmin),
      readOnly: true,
    }
  }

  private buildSystemPrompt(
    settings: AiAssistantStoredSettings,
    descriptors: Array<{ name: string; resourceId: string; action: 'list' | 'show' | 'search' }>,
    sqlResources: AiAssistantSqlResource[],
    sqlToolAvailable: boolean,
    clientContext?: AiClientContext,
  ): string {
    const hasNavigateTool = descriptors.some((d) => d.name === 'navigate_to')
    const hasMediaDraftTool = descriptors.some((d) => d.name === 'draft_media_generation')
    const lines = [
      'You are the Modern Admin AI assistant.',
      'You answer questions about admin data, build reports, inspect relationships, and explain findings.',
      'You are strictly read-only for record data: never create, edit, or delete records, and never offer to do so.',
      'Use only the available tools to inspect data. Never invent records, ids, or field values.',
      'When data is insufficient, ask for the missing filter, record id, or resource explicitly.',
      'When answering, mention concrete record ids or titles, and prefer record citations over prose summaries.',
      'If the user asks for record write operations (create/edit/delete a record), reply that those tools are not available yet.',
      'IMPORTANT: After using tools, you MUST always write a final text answer summarising what you found. Never leave your reply empty — even if the answer is just a list of record titles.',
      ...(hasNavigateTool
        ? [
            'UI NAVIGATION is allowed and encouraged. You have a `navigate_to` tool that takes the user to a specific admin page. This is NOT a write operation — it only changes which page is displayed in the browser.',
            'Call `navigate_to` whenever the user asks to open, go to, show, switch to, or otherwise navigate. Supported routes: { name: "home" }, { name: "audit-log" }, { name: "list", resourceId }, { name: "show", resourceId, recordId }, { name: "settings", section? }.',
            "After calling `navigate_to`, briefly confirm in the user's language that navigation completed; do not say navigation is unavailable.",
            'When the user uses contextual references such as "this", "current", or their equivalents in another language, resolve the subject from the current pathname before navigating.',
          ]
        : []),
      ...(hasMediaDraftTool
        ? [
            'MEDIA DRAFTS are available through `draft_media_generation`. Use it when the user asks to create or generate an image, video, or audio asset.',
            'The tool only opens a prefilled draft. It does not start a paid request; tell the user to review the model and confirm the cost in the form.',
          ]
        : []),
      ...(clientContext?.pathname
        ? [
            `The user is currently viewing the admin page at path "${clientContext.pathname}". Use this to ground references like "this post" or "the current record". Path formats: "/resources/<resourceId>" is a list page; "/resources/<resourceId>/<recordId>" is a record's detail (show) page; "/resources/<resourceId>/<recordId>/edit" is its edit page; "/resources/<resourceId>/new" is the create page. When the path contains a <recordId> segment, treat that resource and record as the implicit subject of the conversation.`,
          ]
        : []),
      ...(sqlToolAvailable
        ? [
            'You have access to the `execute_sql` tool for aggregation, counting, grouping, and JOIN queries.',
            'Prefer `execute_sql` over multiple list calls when the question involves counting, ranking, or comparing across records.',
            'When preparing the `query` argument for `execute_sql`, act as a PostgreSQL SQL query generator.',
            'The `query` argument MUST contain only one raw SELECT statement. No explanations, no markdown, no comments unless the fallback below is required.',
            'Use only tables and columns from the SQL schema hints below. If the requested table or column does not exist, call `execute_sql` with: SELECT 1 WHERE FALSE; -- requested column/table does not exist',
            'Write every table name exactly as shown in SQL schema hints and wrap it in double quotes, for example "post" or "regional_content".',
            'Write every column name exactly as shown in SQL schema hints and wrap it in double quotes, for example "authorId" or "postId".',
            'For aliases, prefer short quoted aliases and qualify columns as "alias"."columnName".',
            'Use true/false for boolean values, not 1/0.',
            'Use ILIKE for case-insensitive text search.',
            'Always end SQL queries with a semicolon.',
            'Do not use SQLite/MySQL introspection such as PRAGMA or pragma_table_info.',
          ]
        : []),
    ]
    const grouped = new Map<string, Array<'list' | 'show' | 'search'>>()
    for (const descriptor of descriptors) {
      // Skip synthetic descriptors (`__sql__` for execute_sql, `__ui__` for
      // navigate_to). They are not real resources — listing them here would
      // make the model think it can `list __sql__` / `list __ui__`.
      if (descriptor.resourceId.startsWith('__')) continue
      const list = grouped.get(descriptor.resourceId) ?? []
      list.push(descriptor.action)
      grouped.set(descriptor.resourceId, list)
    }
    if (grouped.size > 0) {
      const summary = [...grouped.entries()]
        .map(([resourceId, actions]) => `${resourceId}: ${actions.join(', ')}`)
        .join('; ')
      lines.push(`Available resources and actions: ${summary}.`)
    }
    if (sqlToolAvailable && sqlResources.length > 0) {
      lines.push('SQL schema hints:')
      for (const resource of sqlResources) {
        const columns = resource.columns
          .slice(0, 32)
          .map((column) => {
            const nullable = column.nullable ? 'nullable' : 'not null'
            const reference = column.reference ? `, references resource ${column.reference}` : ''
            return `"${column.name}" (${column.type}, ${nullable}${reference})`
          })
          .join(', ')
        const suffix = resource.columns.length > 32 ? ', ...' : ''
        lines.push(
          `- resource "${resource.resourceId}" uses SQL table "${resource.tableName}" with columns: ${columns}${suffix}`,
        )
      }
    }
    if (settings.systemPrompt?.trim()) {
      lines.push(settings.systemPrompt.trim())
    }
    return lines.join('\n')
  }

  private isDebugEnabled(): boolean {
    return this.options.aiAssistant?.debug ?? isTruthyEnv(process.env.AI_ASSISTANT_DEBUG)
  }

  private maskApiKey(apiKey: string): string {
    if (apiKey.length <= 8) return '••••'
    return `${apiKey.slice(0, 4)}••••${apiKey.slice(-4)}`
  }

  /**
   * Decide whether the `execute_sql` tool may be wired for this request.
   * Returns the configured `rawQuery` when the current admin's role
   * grants `__sql__:execute` (matrix wildcards apply); returns
   * `undefined` otherwise so `buildAiAssistantTools` skips registering
   * the tool entirely. Default-deny: missing role data → no SQL.
   */
  private async resolveRawQueryForRequest(
    currentAdmin: CurrentAdmin | undefined,
    debug: boolean,
  ): Promise<((sql: string) => Promise<unknown[]>) | undefined> {
    const rawQuery = this.options.aiAssistant?.rawQuery
    if (!rawQuery) return undefined
    const role = currentAdmin?.role
    if (typeof role !== 'string' || role.length === 0) {
      if (debug) {
        this.logger.debug(
          'AI execute_sql gated off: current admin has no role; raw SQL requires explicit ' +
            `${AI_SQL_PERMISSION_RESOURCE}:${AI_SQL_PERMISSION_ACTION} grant.`,
        )
      }
      return undefined
    }
    const perms = await this.admin.getRolePermissions(role)
    if (!perms) {
      if (debug) {
        this.logger.debug(
          `AI execute_sql gated off: role "${role}" has no permission row ` +
            `(rolesResourceId configured? ${Boolean(this.admin.options.rolesResourceId)}).`,
        )
      }
      return undefined
    }
    if (!permissionsAllow(perms, AI_SQL_PERMISSION_RESOURCE, AI_SQL_PERMISSION_ACTION)) {
      if (debug) {
        this.logger.debug(
          `AI execute_sql gated off: role "${role}" lacks ` +
            `${AI_SQL_PERMISSION_RESOURCE}:${AI_SQL_PERMISSION_ACTION} grant.`,
        )
      }
      return undefined
    }
    return rawQuery
  }

  private canManage(currentAdmin?: CurrentAdmin): boolean {
    const allowed = this.options.aiAssistant?.manageRoles ?? ['admin']
    const role = currentAdmin?.role
    return typeof role === 'string' ? allowed.includes(role) : false
  }

  /**
   * Whether this admin may mutate the shared global dashboard. Uses the
   * framework-wide `dashboardRoles` (same list the DashboardController PUT
   * gate honours) rather than the AI-specific manageRoles, so REST and AI
   * writes stay in lockstep. Defaults to `['admin']`.
   */
  private canManageDashboard(currentAdmin?: CurrentAdmin): boolean {
    const allowed = this.options.dashboardRoles ?? ['admin']
    const role = currentAdmin?.role
    return typeof role === 'string' ? allowed.includes(role) : false
  }

  private isChatAllowed(currentAdmin?: CurrentAdmin): boolean {
    const allowed = this.options.aiAssistant?.chatRoles
    if (!allowed || allowed.length === 0) return true
    const role = currentAdmin?.role
    return typeof role === 'string' && allowed.includes(role)
  }

  private assertManageAllowed(currentAdmin?: CurrentAdmin): void {
    if (!this.canManage(currentAdmin)) {
      throw new ForbiddenException('You are not allowed to manage AI assistant settings')
    }
  }

  private assertChatAllowed(currentAdmin?: CurrentAdmin): void {
    if (!this.isChatAllowed(currentAdmin)) {
      throw new ForbiddenException('You are not allowed to use AI assistant')
    }
  }

  private canDraftMedia(currentAdmin?: CurrentAdmin): boolean {
    const config = this.options.mediaGeneration
    const role = currentAdmin?.role ? String(currentAdmin.role) : ''
    return Boolean(config && role && (config.generateRoles ?? ['admin']).includes(role))
  }
}

const dedupeCitations = (items: AiAssistantCitation[]): AiAssistantCitation[] => {
  const seen = new Set<string>()
  const result: AiAssistantCitation[] = []
  for (const item of items) {
    const key = `${item.resourceId}#${item.recordId ?? ''}`
    if (seen.has(key)) continue
    seen.add(key)
    result.push(item)
  }
  return result
}

const dedupeUiActions = (actions: AiUiAction[]): AiUiAction[] => {
  const seen = new Set<string>()
  const result: AiUiAction[] = []
  for (const action of actions) {
    const key = JSON.stringify(action)
    if (seen.has(key)) continue
    seen.add(key)
    result.push(action)
  }
  return result
}

const titleFromTask = (task: AiTask): string => {
  const messages = Array.isArray(task.input?.messages)
    ? (task.input.messages as Array<{ role?: unknown; content?: unknown }>)
    : []
  const firstUser = messages.find(
    (message) => message.role === 'user' && typeof message.content === 'string',
  )
  const title = typeof firstUser?.content === 'string' ? firstUser.content.trim() : ''
  return title.length > 80 ? `${title.slice(0, 77)}...` : title || task.id
}

const summarizeToolResults = (
  toolResults: Array<{ toolName?: string; output: unknown }>,
  locale: string | undefined,
  serverLocales: ModernAdminModuleOptions['serverLocales'],
): string => {
  const lastSuccessful = [...toolResults].reverse().find((toolResult) => {
    const output = toolResult.output as
      { rows?: unknown[]; records?: unknown[]; error?: unknown } | undefined
    return output && !output.error && (Array.isArray(output.rows) || Array.isArray(output.records))
  })
  if (!lastSuccessful) {
    return translate(locale, 'aiAssistant:fallback.noToolResult', undefined, serverLocales)
  }

  const output = lastSuccessful.output as {
    rows?: unknown[]
    records?: unknown[]
    rowCount?: number
    total?: number
  }
  const rows = output.rows ?? output.records ?? []
  if (rows.length === 0) {
    return translate(locale, 'aiAssistant:fallback.noRows', undefined, serverLocales)
  }

  const count = output.rowCount ?? output.total ?? rows.length
  const preview = rows.slice(0, 10).map((row, index) => `${index + 1}. ${formatToolRow(row)}`)
  return [
    translate(locale, 'aiAssistant:fallback.rowsFound', { count }, serverLocales),
    ...preview,
  ].join('\n')
}

const formatToolRow = (row: unknown): string => {
  if (!row || typeof row !== 'object') return String(row)
  return Object.entries(row as Record<string, unknown>)
    .filter(([key]) => key !== 'citations')
    .slice(0, 8)
    .map(([key, value]) => `${key}: ${String(value)}`)
    .join(', ')
}
