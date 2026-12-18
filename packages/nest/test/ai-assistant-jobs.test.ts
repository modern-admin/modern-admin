import { describe, expect, mock, test } from 'bun:test'
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common'
import {
  BaseProperty,
  createMemorySystem,
  ModernAdmin,
  uuidv7,
  type CurrentAdmin,
} from '@modern-admin/core'
import { DashboardController } from '../src/dashboard.controller.js'
import { AiAssistantController } from '../src/ai-assistant.controller.js'
import { AssistantPresenter } from '../src/ai-presentation.js'
import { AI_ASSISTANT_SETTINGS_KEY, AiAssistantService } from '../src/ai-assistant.service.js'
import type { AiAssistantChatJobData } from '../src/ai-assistant.types.js'
import type { ILlmProvider, LlmTool } from '../src/llm-provider.js'
import { FakeResource } from './_helpers/fake-adapter.js'

const user = { id: 'one', role: 'viewer' }
const manager = { id: 'two', role: 'admin' }
const messages = [{ role: 'user', content: 'First question' }] as const
const reply = { text: 'ok', toolCalls: [], toolResults: [] }

function fixture(
  generate: ILlmProvider['generate'] = async () => reply,
  admin = new ModernAdmin(),
) {
  const { configStore, aiTaskStore } = createMemorySystem()
  const enqueue = mock((_data: AiAssistantChatJobData) => {})
  const provider: ILlmProvider = {
    id: 'local',
    defaultModel: 'test',
    isConfigured: () => true,
    generate,
  }
  const aiAssistant = {
    provider,
    apiKey: 'from-environment',
    systemPrompt: 'private instructions',
    queue: { dispatcher: { enqueue } },
    chatRoles: ['viewer', 'admin'],
    resolveCurrentAdmin: undefined as ((id: string) => Promise<CurrentAdmin | null>) | undefined,
  }
  const service = new AiAssistantService(admin, { configStore, aiTaskStore, aiAssistant })
  const send = (requestId = uuidv7(), current = user) =>
    service.enqueueChat([...messages], current, requestId, 'ru')
  const job = (index = 0) => enqueue.mock.calls.at(index)![0]
  return { service, configStore, aiTaskStore, aiAssistant, enqueue, send, job }
}

function call(tool: LlmTool | undefined, input: unknown) {
  if (!tool?.execute) throw new Error('Missing tool')
  return tool.execute(input as never)
}

describe('assistant jobs', () => {
  test('deduplicates parallel submissions by user, even beyond recent history', async () => {
    const { send, enqueue, job, service, aiTaskStore } = fixture()
    const id = uuidv7()
    const [a, b] = await Promise.all([send(id), send(id)])
    expect(a).toEqual(b)
    expect(enqueue).toHaveBeenCalledTimes(1)
    expect((await aiTaskStore.list()).length).toBe(1)
    await service.runChatJob(job())
    await Promise.all(Array.from({ length: 22 }, () => send()))
    expect(await send(id)).toEqual({ taskId: a.taskId, status: 'succeeded' })
    expect((await send(id, manager)).taskId).not.toBe(a.taskId)
    expect(enqueue).toHaveBeenCalledTimes(24)
  })

  test('only one worker runs, executes the stored request, and reuses a completed answer', async () => {
    const generate = mock<ILlmProvider['generate']>(async ({ messages, tools }) => {
      expect(messages[0]?.content).toBe('First question')
      expect(tools.create_dashboard_chart).toBeUndefined()
      return reply
    })
    const { send, job, service } = fixture(generate)
    await send()
    const delivery = { ...job(), messages: [], currentAdmin: { ...user, role: 'admin' } }
    const result = await Promise.allSettled([
      service.runChatJob(delivery),
      service.runChatJob(delivery),
    ])
    expect(result.filter((item) => item.status === 'fulfilled')).toHaveLength(1)
    expect(await service.runChatJob(delivery)).toMatchObject({ text: 'ok' })
    expect(generate).toHaveBeenCalledTimes(1)
  })

  test('a worker can recheck membership without storing extra claims', async () => {
    const generate = mock<ILlmProvider['generate']>(async ({ tools }) => {
      expect(tools.create_dashboard_chart).toBeUndefined()
      return reply
    })
    const { service, send, job, aiAssistant, aiTaskStore } = fixture(generate)
    const { taskId } = await send(uuidv7(), manager)
    aiAssistant.resolveCurrentAdmin = async (id) => ({
      id,
      role: 'viewer',
      tenant: 'private-scope',
    })
    await service.runChatJob(job())
    expect(JSON.stringify(await aiTaskStore.get(taskId))).not.toContain('private-scope')
    for (const invalid of [null, manager, { ...user, role: 'revoked' }]) {
      await send()
      aiAssistant.resolveCurrentAdmin = async () => invalid
      await expect(service.runChatJob(job(-1))).rejects.toBeInstanceOf(ForbiddenException)
    }
    expect(generate).toHaveBeenCalledTimes(1)
  })

  test('a queue failure and an early worker failure do not strand tasks', async () => {
    const { service, aiTaskStore, enqueue, send, job, aiAssistant } = fixture()
    enqueue.mockImplementationOnce(() => {
      throw new Error('broker offline')
    })
    await expect(send()).rejects.toThrow('broker offline')
    expect((await aiTaskStore.list())[0]?.status).toBe('failed')
    const { taskId } = await send()
    aiAssistant.chatRoles = ['admin']
    await expect(service.runChatJob(job(1))).rejects.toBeInstanceOf(ForbiddenException)
    expect((await aiTaskStore.get(taskId))?.status).toBe('failed')
    await expect(service.getTask(taskId, user)).rejects.toBeInstanceOf(ForbiddenException)
  })

  test('a retry is claimable after a transient generation failure, cancellation is terminal', async () => {
    let calls = 0
    const { service, aiTaskStore, send, job } = fixture(async () => {
      if (++calls === 1) throw new Error('temporarily unavailable')
      return reply
    })
    const { taskId } = await send()
    await expect(service.runChatJob(job(), true)).rejects.toThrow('temporarily unavailable')
    expect((await aiTaskStore.get(taskId))?.status).toBe('pending')
    await service.runChatJob(job())
    expect((await aiTaskStore.get(taskId))?.status).toBe('succeeded')
    const other = await send()
    await aiTaskStore.updateStatus(other.taskId, { status: 'cancelled' })
    await expect(service.runChatJob(job(1))).rejects.toBeInstanceOf(ConflictException)
    expect((await aiTaskStore.get(other.taskId))?.status).toBe('cancelled')
    expect(calls).toBe(2)
  })

  test('a stalled delivery terminates abandoned work without repeating tools', async () => {
    const { service, aiTaskStore, send, job } = fixture()
    const { taskId } = await send()
    expect(await service.failStalledChatJob(job())).toBe(false)
    await aiTaskStore.claim(taskId)
    expect(await service.failStalledChatJob(job())).toBe(true)
    await expect(service.runChatJob(job())).rejects.toBeInstanceOf(ConflictException)
    expect(await aiTaskStore.get(taskId)).toMatchObject({ status: 'failed' })

    const pending = await send()
    expect(await service.failStalledChatJob(job(1), true)).toBe(true)
    expect(await aiTaskStore.get(pending.taskId)).toMatchObject({ status: 'failed' })
  })

  test('workers in another deployment cannot claim or fail an assistant task', async () => {
    const deployment = (namespace: string) =>
      new ModernAdmin({
        tenancy: {
          namespace,
          resolve: async () => ({ tenantId: 'alpha', role: 'viewer', accessVersion: '1' }),
        },
      })
    const admin = deployment('shop')
    const { service, job, configStore, aiTaskStore, aiAssistant } = fixture(undefined, admin)
    const otherWorker = new AiAssistantService(deployment('library'), {
      configStore,
      aiTaskStore,
      aiAssistant,
    })
    const principal = await admin.resolveTenantPrincipal(user, 'alpha')
    const { taskId } = await service.enqueueChat([...messages], principal, uuidv7())
    const delivery = job()

    await expect(otherWorker.runChatJob(delivery)).rejects.toBeInstanceOf(ForbiddenException)
    expect(await otherWorker.failStalledChatJob(delivery, true)).toBe(false)
    expect((await aiTaskStore.get(taskId))?.status).toBe('pending')

    await expect(service.runChatJob(delivery)).resolves.toMatchObject({ text: 'ok' })
    expect((await aiTaskStore.get(taskId))?.status).toBe('succeeded')
  })

  test('a cancellation during generation blocks late dashboard writes and completion', async () => {
    const { service, aiTaskStore, configStore, send, job } = fixture(async ({ tools }) => {
      await aiTaskStore.updateStatus(job().taskId, { status: 'cancelled' })
      await call(tools.create_dashboard_group, { name: 'Too late' })
      return reply
    })
    const { taskId } = await send(uuidv7(), manager)
    await expect(service.runChatJob(job())).rejects.toBeInstanceOf(ConflictException)
    expect((await aiTaskStore.get(taskId))?.status).toBe('cancelled')
    expect(await configStore.get('global', null, 'dashboard:v1')).toBeUndefined()
  })

  test('a provider failure never publishes partial changes and can safely retry', async () => {
    let calls = 0
    const { service, configStore, send, job } = fixture(async ({ tools }) => {
      await call(tools.create_dashboard_group, { name: 'Draft ' + ++calls })
      if (calls === 1) throw new Error('private upstream details')
      return { ...reply, text: '' }
    })
    const { taskId } = await send(uuidv7(), manager)
    await expect(service.runChatJob(job(), true)).rejects.toThrow()
    expect((await service.getTask(taskId, manager)).status).toBe('pending')
    await expect(service.dashboardReview(taskId, manager)).rejects.toBeInstanceOf(NotFoundException)
    const result = await service.runChatJob(job())
    expect(result.text).toContain('черновик')
    expect(result.dashboardReview).toBeTrue()
    const preview = await service.dashboardReview(taskId, manager)
    expect(preview.after.groups.map((g) => g.name)).toEqual(['Draft 2'])
    expect(await configStore.get('global', null, 'dashboard:v1')).toBeUndefined()
  })

  function reviewFixture() {
    return fixture(async ({ tools }) => {
      await call(tools.create_dashboard_group, { name: 'Draft' })
      return reply
    })
  }

  test('the decision endpoint requires the owner, current dashboard permissions and an exact action', async () => {
    const { service, send, job, configStore, aiTaskStore } = reviewFixture()
    const { taskId } = await send(uuidv7(), manager)
    const response = await service.runChatJob(job())
    expect(response).not.toHaveProperty('dashboardDraft')
    expect(await service.runChatJob(job())).toEqual(response)
    expect((await service.getTask(taskId, manager)).output).not.toHaveProperty('dashboardDraft')
    expect(JSON.stringify(await aiTaskStore.events(taskId))).not.toContain('dashboardDraft')
    const controller = new AiAssistantController(service)
    await expect(
      service.dashboardReview(taskId, { ...manager, id: 'other' }, 'apply'),
    ).rejects.toBeInstanceOf(NotFoundException)
    for (const principal of [
      undefined,
      { ...manager, role: 'viewer' },
      { ...manager, apiKey: {} },
    ]) {
      await expect(service.dashboardReview(taskId, principal, 'apply')).rejects.toBeInstanceOf(
        ForbiddenException,
      )
    }
    for (const body of [{ action: 'apply', after: {} }, { action: 'delete' }, {}]) {
      expect(() => controller.decideDashboard(taskId, body, { currentAdmin: manager })).toThrow(
        BadRequestException,
      )
    }
    expect(await configStore.get('global', null, 'dashboard:v1')).toBeUndefined()
    const discarded = await controller.decideDashboard(
      taskId,
      { action: 'discard' },
      { currentAdmin: manager },
    )
    expect(discarded.status).toBe('discarded')
    await expect(service.dashboardReview(taskId, manager, 'apply')).rejects.toBeInstanceOf(
      ConflictException,
    )
    expect(await configStore.get('global', null, 'dashboard:v1')).toBeUndefined()
  })

  test('revocation between the draft and the click blocks a stale session', async () => {
    const { service, send, job, aiAssistant } = reviewFixture()
    const { taskId } = await send(uuidv7(), manager)
    await service.runChatJob(job())
    aiAssistant.resolveCurrentAdmin = async () => ({ ...manager, role: 'viewer' })
    await expect(service.dashboardReview(taskId, manager, 'apply')).rejects.toBeInstanceOf(
      ForbiddenException,
    )
  })

  test('a failed dashboard write releases the decision so the draft can be discarded', async () => {
    const { service, configStore, send, job } = reviewFixture()
    const { taskId } = await send(uuidv7(), manager)
    await service.runChatJob(job())
    const compareAndSet = configStore.compareAndSet!.bind(configStore)
    configStore.compareAndSet = (...args) => {
      if (args[0] === 'global') throw new Error('Write failed')
      return compareAndSet(...args)
    }
    await expect(service.dashboardReview(taskId, manager, 'apply')).rejects.toThrow('Write failed')
    expect((await service.dashboardReview(taskId, manager, 'discard')).status).toBe('discarded')
    expect(await configStore.get('global', null, 'dashboard:v1')).toBeUndefined()
  })

  test('does not request confirmation when a turn leaves no changes', async () => {
    const { service, send, job } = fixture(async ({ tools }) => {
      const { id } = (await call(tools.create_dashboard_group, { name: 'Temporary' })) as {
        id: string
      }
      await call(tools.delete_dashboard_group, { id })
      return reply
    })
    await send(uuidv7(), manager)
    expect(await service.runChatJob(job())).toMatchObject({ uiActions: [] })
    await expect(service.dashboardReview(job().taskId, manager)).rejects.toBeInstanceOf(
      NotFoundException,
    )
  })

  test('competing drafts, repeat submissions and undo cannot overwrite subsequent changes', async () => {
    const { service, configStore, send, job } = reviewFixture()
    const ids = await Promise.all([send(uuidv7(), manager), send(uuidv7(), manager)])
    await Promise.all([service.runChatJob(job()), service.runChatJob(job(1))])
    const first = ids[0].taskId
    const second = ids[1].taskId
    const responses = await Promise.allSettled(
      [first, first, second].map((id) => service.dashboardReview(id, manager, 'apply')),
    )
    expect(responses.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    expect((await service.dashboardReview(second, manager)).status).toBe('stale')
    const manual = new DashboardController({ configStore })
    const { dashboard, revision } = await manual.load()
    expect(dashboard.groups[0]?.name).toBe('Draft')
    await manual.save(
      { ...dashboard, groups: [{ ...dashboard.groups[0], name: 'Manual' }] },
      { currentAdmin: manager },
      `"${revision}"`,
    )
    await expect(service.dashboardReview(first, manager, 'undo')).rejects.toBeInstanceOf(
      ConflictException,
    )
    expect((await manual.load()).dashboard.groups[0]?.name).toBe('Manual')
  })

  test('undo restores the exact original, works from history and cannot be replayed', async () => {
    const { service, configStore, job } = reviewFixture()
    const manual = new DashboardController({ configStore })
    const before = {
      version: 1 as const,
      charts: [],
      groups: [
        {
          id: uuidv7(),
          order: 0,
          name: 'Initial',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ],
    }
    const { revision } = await manual.load()
    await manual.save(before, { currentAdmin: manager }, `"${revision}"`)
    const conversation = uuidv7()
    const { taskId } = await service.enqueueChat(
      [...messages],
      manager,
      uuidv7(),
      'en',
      conversation,
    )
    await service.runChatJob(job())
    const draft = await service.dashboardReview(taskId, manager)
    expect(draft.messages).toMatchObject([
      { version: '1.0', createSurface: { surfaceId: taskId } },
      {
        version: '1.0',
        updateComponents: {
          components: [
            {
              component: 'DashboardReview',
              apply: { event: { name: 'apply' } },
              discard: { event: { name: 'discard' } },
            },
          ],
        },
      },
    ])
    await service.dashboardReview(taskId, manager, 'apply')
    expect((await manual.load()).dashboard).toEqual(draft.after)
    await service.enqueueChat(
      [...messages, { role: 'assistant', content: 'ok' }, ...messages],
      manager,
      uuidv7(),
      'en',
      conversation,
    )
    expect((await service.listChatHistory(manager))[0]?.reviews).toEqual([{ taskId, index: 1 }])
    const undone = await service.dashboardReview(taskId, manager, 'undo')
    expect(undone.status).toBe('undone')
    expect((await manual.load()).dashboard).toEqual(before)
    for (const action of ['apply', 'undo'] as const)
      await expect(service.dashboardReview(taskId, manager, action)).rejects.toBeInstanceOf(
        ConflictException,
      )
  })

  test('chat tasks are scoped to chat access, owner and kind, without broker metadata', async () => {
    const { send, service, aiTaskStore } = fixture()
    const { taskId } = await send()
    await expect(service.getTask(taskId, { ...user, id: 'other' })).rejects.toBeInstanceOf(
      ForbiddenException,
    )
    const task = await service.getTask(taskId, user)
    expect(task.input.messages).toEqual([...messages])
    expect(task.input).not.toHaveProperty('currentAdmin')
    expect(task.input).not.toHaveProperty('dispatchId')
    expect(task).not.toHaveProperty('idempotencyKey')
    const media = await aiTaskStore.enqueue({ kind: 'media-generation', userId: user.id })
    await expect(service.getTask(media.id, manager)).rejects.toBeInstanceOf(NotFoundException)
    await expect(service.runChatJob({ taskId: media.id, messages: [] })).rejects.toBeInstanceOf(
      NotFoundException,
    )
    expect((await aiTaskStore.get(media.id))?.status).toBe('pending')
  })

  test('keeps secrets private and follows environment rotation after saving model settings', async () => {
    const { service, configStore, aiAssistant } = fixture()
    expect(await service.getSettings(user)).toMatchObject({
      systemPrompt: '',
      maskedApiKey: null,
      canChat: true,
    })
    const update = { model: 'other', enabled: true }
    await service.updateSettings(update, manager)
    expect(
      JSON.stringify(await configStore.get('global', null, AI_ASSISTANT_SETTINGS_KEY)),
    ).not.toContain('from-environment')
    aiAssistant.apiKey = 'rotated-secret'
    expect(await service.getSettings(manager)).toMatchObject({
      maskedApiKey: 'rota••••cret',
      systemPrompt: 'private instructions',
    })
    await service.updateSettings({ ...update, apiKey: 'saved-secret' }, manager)
    expect((await service.updateSettings(update, manager)).maskedApiKey).toBe('save••••cret')
  })

  test('malformed turns never reach the queue', async () => {
    const { service, enqueue } = fixture()
    const controller = new AiAssistantController(service)
    for (const message of [
      { role: 'assistant', content: 'ok' },
      { role: 'user', content: '  ' },
    ]) {
      await expect(
        controller.chat({ messages: [message] }, { currentAdmin: user }),
      ).rejects.toBeInstanceOf(BadRequestException)
    }
    expect(enqueue).not.toHaveBeenCalled()
  })

  test('limits model hints to allowed actions and properties, including hidden search', async () => {
    class Example extends FakeResource {
      override properties() {
        return [...super.properties(), new BaseProperty({ path: 'internal' })]
      }
    }
    const admin = new ModernAdmin({
      resources: [
        {
          resource: new Example({ name: 'posts', rows: [] }),
          options: {
            properties: { internal: { isAccessible: false } },
            actions: { show: { isAccessible: false } },
          },
        },
      ],
    })
    const { service, send, job } = fixture(async ({ system, tools }) => {
      expect(system).toContain('posts: list, search')
      expect(system).not.toContain('posts: list, show')
      const meta = await call(tools.describe_resource, { resourceId: 'posts' })
      expect(JSON.stringify(meta)).not.toContain('internal')
      for (const field of ['internal', 'unknown']) {
        expect(
          await call(tools.query_resource, {
            action: 'list',
            resourceId: 'posts',
            filters: { [field]: 1 },
          }),
        ).toHaveProperty('error')
      }
      return reply
    }, admin)
    await send()
    await service.runChatJob(job())
  })
})

describe('assistant presentations', () => {
  test('attaches a UTF-8 Markdown report with selected query columns to the owner’s chat', async () => {
    const admin = new ModernAdmin({
      resources: [
        new FakeResource({
          name: 'orders',
          rows: [
            { id: 'one', name: 'A | B\n<test>' },
            { id: 'two', name: '[link](url)' },
          ],
        }),
      ],
    })
    const filename = 'Отчёт за неделю.md'
    const content = '# Отчёт\n\n## Заказы'
    const expected =
      content + '\n\n| name |\n| --- |\n| A \\| B &lt;test&gt; |\n| \\[link\\](url) |\n'
    const { service, job, send } = fixture(async ({ tools, system }) => {
      expect(system).toContain('write_markdown')
      const report = { filename, content }
      const query = { resourceId: 'orders', action: 'list' }
      const page = (await call(tools.query_resource, { ...query, perPage: 1 })) as {
        sourceId: string
      }
      const { sourceId } = (await call(tools.query_resource, query)) as { sourceId: string }
      for (const table of [
        { sourceId: page.sourceId, columns: ['name'] },
        { sourceId: uuidv7(), columns: ['name'] },
        { sourceId, columns: ['private'] },
        { sourceId, columns: ['name'], rows: [['fake']] },
      ])
        expect(await call(tools.write_markdown, { ...report, table })).toHaveProperty('error')
      const output = await call(tools.write_markdown, {
        ...report,
        table: { sourceId, columns: ['name'] },
      })
      expect(output).toEqual({
        ok: true,
        filename,
        bytes: Buffer.byteLength(expected),
        citations: [],
      })
      expect(
        await call(tools.write_markdown, { filename: 'Заметки', content: '   - Один\n' }),
      ).toMatchObject({ ok: true, filename: 'Заметки.md' })
      return { ...reply, text: '' }
    }, admin)
    const { taskId } = await send()
    const result = await service.runChatJob(job())
    expect(result.text).toBe(filename)
    expect(result.presentation?.blocks).toMatchObject([
      { kind: 'markdown', title: filename, content: expected, bytes: Buffer.byteLength(expected) },
      { kind: 'markdown', title: 'Заметки.md', content: '   - Один\n' },
    ])
    expect(JSON.stringify(result.presentation?.messages)).not.toContain('Заказы')
    expect((await service.getTask(taskId, user)).output?.presentation).toEqual(result.presentation)
    expect((await service.getTask(taskId, manager)).output).not.toHaveProperty('presentation')
    expect((await service.listChatHistory(user))[0]?.presentations).toEqual([{ taskId, index: 1 }])
  })

  test('creates an HTML document from authorized data and revises its saved blocks in the same transcript', async () => {
    const admin = new ModernAdmin({
      resources: [
        new FakeResource({
          name: 'orders',
          rows: [
            { id: 'one', name: 'First' },
            { id: 'two', name: 'Second' },
          ],
        }),
      ],
    })
    const conversation = uuidv7()
    const draft = (content: object, title = 'Orders') => ({
      title,
      theme: { template: 'executive' },
      pages: [{ title, sections: [{ columns: 2, blocks: [{ span: 2, content }] }] }],
    })
    let originalTaskId: string
    const { service, job } = fixture(async ({ tools, messages: transcript }) => {
      if (transcript.length === 1) {
        const { sourceId } = (await call(tools.query_resource, {
          resourceId: 'orders',
          action: 'list',
        })) as { sourceId: string }
        const table = { kind: 'table', title: 'Items', sourceId, columns: ['name'] }
        expect(
          await call(tools.create_report, draft({ ...table, rows: [['Fabricated']] })),
        ).toHaveProperty('error')
        expect(
          await call(tools.create_report, draft({ ...table, columns: ['private'] })),
        ).toHaveProperty('error')
        expect(await call(tools.create_report, draft(table))).toMatchObject({
          ok: true,
          format: 'report',
        })
        expect(
          await call(tools.create_presentation, draft({ kind: 'heading', title: 'Deck' })),
        ).toHaveProperty('error')
      } else {
        const found = await call(tools.get_document, { taskId: originalTaskId })
        if (transcript.at(-1)?.content === 'No access') {
          expect(found).toHaveProperty('error')
          expect(
            await call(tools.update_document, {
              taskId: originalTaskId,
              ...draft({ kind: 'heading', title: 'Ignored' }),
            }),
          ).toHaveProperty('error')
          return reply
        }
        expect(found).toMatchObject({ taskId: originalTaskId })
        const previous = found as {
          document: { pages: { sections: { blocks: { id: string }[] }[] }[] }
        }
        const blockId = previous.document.pages[0]!.sections[0]!.blocks[0]!.id
        expect(
          await call(tools.update_document, {
            taskId: originalTaskId,
            ...draft({ kind: 'saved', blockId }, 'Revised orders'),
            theme: { template: 'executive', mode: 'dark' },
          }),
        ).toMatchObject({ ok: true, format: 'report' })
      }
      return { ...reply, text: '' }
    }, admin)

    originalTaskId = (await service.enqueueChat([...messages], user, uuidv7(), 'en', conversation))
      .taskId
    const first = await service.runChatJob(job())
    expect(first.presentation?.blocks).toMatchObject([
      {
        kind: 'document',
        document: {
          version: 1,
          format: 'report',
          pages: [
            {
              sections: [
                {
                  blocks: [
                    {
                      content: { kind: 'table', rows: [['First'], ['Second']] },
                    },
                  ],
                },
              ],
            },
          ],
        },
      },
    ])
    const next = [...messages, { role: 'assistant' as const, content: first.text }]
    await service.enqueueChat(
      [...next, { role: 'user', content: 'Make it dark' }],
      user,
      uuidv7(),
      'en',
      conversation,
    )
    const revised = await service.runChatJob(job(-1))
    expect(revised.presentation?.blocks).toMatchObject([
      {
        kind: 'document',
        title: 'Revised orders',
        document: {
          theme: { mode: 'dark' },
          pages: [{ sections: [{ blocks: [{ content: { rows: [['First'], ['Second']] } }] }] }],
        },
      },
    ])
    expect((await service.getTask(originalTaskId, manager)).output).not.toHaveProperty(
      'presentation',
    )
    expect((await service.listChatHistory(user))[0]?.presentations).toHaveLength(2)
    for (const [principal, otherConversation] of [
      [manager, conversation],
      [user, uuidv7()],
    ] as const) {
      await service.enqueueChat(
        [...next, { role: 'user', content: 'No access' }],
        principal,
        uuidv7(),
        'en',
        otherConversation,
      )
      expect((await service.runChatJob(job(-1))).presentation).toBeUndefined()
    }
  })

  test('uses the selected row for comparisons from the same source and supports both percentage scales', async () => {
    const presenter = new AssistantPresenter()
    const { sourceId } = presenter.source('Sales', [
      { actual: 100, prior: 95 },
      { actual: 200, prior: 170, points: 35, ratio: 0.35 },
    ])
    const { sourceId: previousSourceId } = presenter.source('Earlier sales', [{ prior: 160 }])
    const comparison = {
      kind: 'comparison',
      sourceId,
      column: 'actual',
      row: 1,
      previousColumn: 'prior',
    }
    const blocks = [
      comparison,
      { ...comparison, previousRow: 0 },
      { ...comparison, previousSourceId },
      { kind: 'metric', sourceId, column: 'points', row: 1, numberFormat: 'percent' },
      { kind: 'progress', sourceId, column: 'ratio', row: 1, percentScale: 'ratio' },
    ].map((content) => ({ content: { title: 'Sales', ...content } }))
    expect(
      await call(presenter.documentTools.create_report, {
        title: 'Sales',
        theme: { template: 'minimal' },
        pages: [{ title: 'Summary', sections: [{ blocks }] }],
      }),
    ).toMatchObject({ ok: true })
    const block = presenter.finish(uuidv7())?.blocks[0]
    expect(
      block?.kind === 'document' && block.document.pages[0]?.sections[0]?.blocks,
    ).toMatchObject([
      { content: { value: 200, previous: 170 } },
      { content: { value: 200, previous: 95 } },
      { content: { value: 200, previous: 160 } },
      { content: { value: 35, percentScale: 'points' } },
      { content: { value: 35 } },
    ])
  })

  test('scopes documents and revisions to the active organization and rechecks membership in the worker', async () => {
    let membership = true
    const admin = new ModernAdmin({
      features: { aiAssistant: true },
      tenancy: {
        resolve: async (current, tenantId) =>
          membership && current.id === user.id && tenantId && ['alpha', 'beta'].includes(tenantId)
            ? { tenantId, role: 'viewer', accessVersion: '1' }
            : null,
      },
    })
    const alpha = (await admin.resolveTenantPrincipal(user, 'alpha'))!
    const beta = (await admin.resolveTenantPrincipal(user, 'beta'))!
    const conversation = uuidv7()
    const requestId = uuidv7()
    let taskId: string
    const { service, job, aiTaskStore } = fixture(async ({ tools, messages: transcript }) => {
      expect(tools.execute_sql).toBeUndefined()
      expect(tools.create_dashboard_chart).toBeUndefined()
      if (transcript.length === 1) {
        expect(
          await call(tools.create_presentation, {
            title: 'Private deck',
            theme: { template: 'minimal' },
            pages: [
              {
                title: 'First',
                sections: [{ blocks: [{ content: { kind: 'heading', title: 'Slide' } }] }],
              },
            ],
          }),
        ).toMatchObject({ ok: true })
      } else if (transcript.at(-1)?.content === 'Change it here') {
        expect(await call(tools.get_document, {})).toMatchObject({ taskId })
      } else {
        expect(await call(tools.get_document, { taskId })).toHaveProperty('error')
        expect(await call(tools.get_document, {})).toHaveProperty('error')
      }
      return { ...reply, text: '' }
    }, admin)

    taskId = (await service.enqueueChat([...messages], alpha, requestId, 'en', conversation)).taskId
    const result = await service.runChatJob(job())
    expect((await service.getTask(taskId, alpha)).output?.presentation).toEqual(result.presentation)
    expect(await service.listChatHistory(beta)).toEqual([])
    await expect(service.getTask(taskId, beta)).rejects.toBeInstanceOf(NotFoundException)
    const second = await service.enqueueChat(
      [
        ...messages,
        { role: 'assistant', content: result.text },
        { role: 'user', content: 'Change it' },
      ],
      beta,
      requestId,
      'en',
      conversation,
    )
    expect(second.taskId).not.toBe(taskId)
    expect((await service.runChatJob(job(-1))).presentation).toBeUndefined()
    expect((await admin.toJSON(alpha)).features.aiAssistant).toBe(true)
    const otherScope = (await aiTaskStore.get(second.taskId))?.input.tenantScope
    // Put more than a full page of newer tasks for the same owner in beta.
    for (let i = 0; i < 100; i++) {
      const task = await aiTaskStore.enqueue({
        kind: 'assistant-chat',
        userId: user.id,
        input: { tenantScope: otherScope, conversationId: conversation },
      })
      task.createdAt = '9999-01-01T00:00:00.000Z'
      await aiTaskStore.updateStatus(task.id, { status: 'succeeded' })
    }
    expect(await service.listChatHistory(alpha)).toMatchObject([{ taskId }])
    await service.enqueueChat(
      [
        ...messages,
        { role: 'assistant', content: result.text },
        { role: 'user', content: 'Change it here' },
      ],
      alpha,
      uuidv7(),
      'en',
      conversation,
    )
    await service.runChatJob(job(-1))
    await service.enqueueChat([...messages], alpha, uuidv7(), 'en', conversation)
    membership = false
    await expect(service.runChatJob(job(-1))).rejects.toThrow()
  })

  test('allows exactly 10 MiB of UTF-8 Markdown per reply, including across files', async () => {
    const limit = 10 * 1024 * 1024
    const content = 'я'.repeat(limit / 2)
    const file = { filename: 'report.md', content }
    const single = new AssistantPresenter().markdownTool
    expect(await call(single, { ...file, content: content + 'x' })).toHaveProperty('error')
    expect(await call(single, file)).toMatchObject({ ok: true, bytes: limit })
    const multiple = new AssistantPresenter().markdownTool
    expect(await call(multiple, { ...file, content: content.slice(1) })).toMatchObject({
      ok: true,
      bytes: limit - 2,
    })
    expect(await call(multiple, { filename: 'notes.md', content: 'abc' })).toHaveProperty('error')
    expect(await call(multiple, { filename: 'notes.md', content: 'ab' })).toMatchObject({
      ok: true,
    })
  })

  test('rejects unsafe filenames, duplicate files, empty documents and excessive card counts', async () => {
    const { service, job, send } = fixture(async ({ tools }) => {
      const write = (filename: string, content = 'ok') =>
        call(tools.write_markdown, { filename, content })
      for (const name of [
        '../test.md',
        'C:\\temp\\test.md',
        'https://example.org',
        'aux.md',
        '.md',
        'img\u202egnp.md',
      ]) {
        expect(await write(name)).toHaveProperty('error')
      }
      for (const text of [' \n', 'a\0b'])
        expect(await write('report.md', text)).toHaveProperty('error')
      expect(await write('report.MD')).toMatchObject({ ok: true, filename: 'report.md' })
      expect(await write('Report')).toHaveProperty('error')
      expect(
        await call(tools.present_ui, {
          blocks: Array(7).fill({ kind: 'steps', title: 'Plan', items: ['Read'] }),
        }),
      ).toMatchObject({ ok: true })
      expect(await write('notes.md')).toHaveProperty('error')
      return reply
    })
    await send()
    expect((await service.runChatJob(job())).presentation?.blocks).toHaveLength(8)
  })

  test('binds answers to the original form, owner and conversation', async () => {
    const conversation = uuidv7()
    const { service, job, enqueue } = fixture(async ({ tools, messages: turns }) => {
      if (turns.length > 1) {
        expect(turns.at(-1)?.content).toBe('Report\nMonth — May\nGroups — A, C')
        return reply
      }
      const fields = [
        { label: 'Month', type: 'select', required: true, options: ['May', 'June'] },
        { label: 'Groups', type: 'multi', options: ['A', 'B', 'C'] },
        { label: 'Start', type: 'date' },
        { label: 'Limit', type: 'number' },
      ]
      expect(
        await call(tools.present_ui, { blocks: [{ kind: 'form', title: 'Report', fields }] }),
      ).toMatchObject({ ok: true })
      return { ...reply, text: '' }
    })
    const { taskId } = await service.enqueueChat([...messages], user, uuidv7(), 'en', conversation)
    const result = await service.runChatJob(job())
    expect(result.text).toBe('Report')
    expect((await service.getTask(taskId, manager)).output).not.toHaveProperty('presentation')
    expect((await service.getTask(taskId, user)).output).toHaveProperty('presentation')
    expect(result.presentation?.messages[0]).toMatchObject({ createSurface: { surfaceId: taskId } })
    expect(result.uiActions).toEqual([])
    const submit = (
      values: string[][],
      who = user,
      id = conversation,
      content = 'Report\nMonth — May\nGroups — A, C',
    ) =>
      service.enqueueChat(
        [...messages, { role: 'assistant', content: 'Report' }, { role: 'user', content }],
        who,
        uuidv7(),
        'en',
        id,
        undefined,
        { taskId, values },
      )
    const valid = [['May'], ['A', 'C'], [], []]
    await expect(submit(valid, manager)).rejects.toBeInstanceOf(NotFoundException)
    await expect(submit(valid, user, uuidv7())).rejects.toBeInstanceOf(NotFoundException)
    await expect(submit(valid, user, conversation, 'forged')).rejects.toBeInstanceOf(
      BadRequestException,
    )
    for (const invalid of [
      [[], [], [], []],
      [['April'], [], [], []],
      [['May'], ['C', 'C'], [], []],
      [['May'], [], ['2026-02-31'], []],
      [['May'], [], [], ['Infinity']],
      [['May']],
    ])
      await expect(submit(invalid)).rejects.toBeInstanceOf(BadRequestException)
    expect(enqueue).toHaveBeenCalledTimes(1)
    await submit(valid)
    await service.runChatJob(job(1))
    expect(await service.listChatHistory(user)).toMatchObject([
      { conversationId: conversation, presentations: [{ taskId, index: 1 }] },
    ])
    expect(await service.listChatHistory(manager)).toEqual([])
  })

  test('only accepts sources from this turn and stages entire requests atomically', async () => {
    const admin = new ModernAdmin({
      resources: [
        new FakeResource({
          name: 'orders',
          rows: [
            { id: 'one', name: 'A' },
            { id: 'two', name: 'B' },
          ],
        }),
      ],
    })
    let sourceId: string | undefined
    const { service, send, job } = fixture(async ({ tools }) => {
      const present = (...blocks: unknown[]) => call(tools.present_ui, { blocks })
      const summary = { kind: 'summary', title: 'Highlights', items: ['Orders'] }
      const choice = { kind: 'choice', title: 'Period', options: ['Week', 'Month'] }
      if (sourceId) {
        expect(await present({ kind: 'metric', title: 'Total', sourceId })).toHaveProperty('error')
        return reply
      }
      const list = (await call(tools.query_resource, {
        resourceId: 'orders',
        action: 'list',
        perPage: 1,
      })) as { sourceId: string }
      sourceId = list.sourceId
      const table = { kind: 'table', title: 'Orders', columns: ['name'], sourceId }
      for (const block of [
        { ...table, columns: ['constructor'] },
        { ...table, rows: [['fake']] },
        { ...choice, options: ['a', 'a'] },
        { ...choice, action: 'delete' },
        { kind: 'chart', title: 'Trend', style: 'bar', sourceId, x: 'name', y: ['missing'] },
        {
          kind: 'chart',
          title: 'Trend',
          style: 'bar',
          sourceId,
          x: 'name',
          y: ['id'],
          values: [123],
        },
      ])
        expect(await present(summary, block)).toHaveProperty('error')
      expect(await present(choice, choice)).toHaveProperty('error')
      expect(
        await present(summary, { kind: 'metric', title: 'Total', sourceId }, table, choice),
      ).toMatchObject({ ok: true })
      expect(await present(choice)).toHaveProperty('error')
      expect(await present(...Array(5).fill(summary))).toHaveProperty('error')
      return reply
    }, admin)
    await send()
    const { presentation } = await service.runChatJob(job())
    expect(presentation?.blocks).toMatchObject([
      { kind: 'summary' },
      { kind: 'metric', value: 2, source: 'orders' },
      { kind: 'table', partial: true, rows: [['A']] },
      { kind: 'choice' },
    ])
    expect(JSON.stringify(presentation)).not.toContain(sourceId!)
    await send()
    expect((await service.runChatJob(job(1))).presentation).toBeUndefined()
  })
})
