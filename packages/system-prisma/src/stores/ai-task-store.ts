import {
  rowToEvent,
  rowToTask,
  uuidv7,
  type AiTask,
  type AiTaskEvent,
  type AiTaskInput,
  type AiTaskStatus,
  type IAiTaskStore,
  type EventRow,
  type TaskRow,
} from '@modern-admin/core'
import type { PrismaDelegate } from '../types.js'

const TERMINAL: AiTaskStatus[] = ['succeeded', 'failed', 'cancelled']

export class PrismaAiTaskStore implements IAiTaskStore {
  constructor(
    private readonly taskDelegate: PrismaDelegate<TaskRow>,
    private readonly eventDelegate: PrismaDelegate<EventRow>,
  ) {}

  async enqueue(input: AiTaskInput): Promise<AiTask> {
    try {
      const row = await this.taskDelegate.create({
        data: {
          id: uuidv7(),
          idempotencyKey: input.idempotencyKey ?? null,
          kind: input.kind,
          resourceId: input.resourceId ?? null,
          recordId: input.recordId ?? null,
          userId: input.userId ?? null,
          status: 'pending',
          input: input.input ?? {},
          progress: null,
        },
      })
      return rowToTask(row)
    } catch (error) {
      if (!input.idempotencyKey) throw error
      const existing = await this.getByIdempotencyKey(input.idempotencyKey)
      if (!existing) throw error
      return existing
    }
  }

  async get(id: string): Promise<AiTask | null> {
    const row = await this.taskDelegate.findUnique({ where: { id } })
    return row ? rowToTask(row) : null
  }

  async claim(id: string): Promise<AiTask | null> {
    const result = await this.taskDelegate.updateMany({
      where: { id, status: 'pending' },
      data: { status: 'running', progress: 5, startedAt: new Date() },
    })
    if (result.count === 0) return null
    return this.get(id)
  }

  async getByIdempotencyKey(idempotencyKey: string): Promise<AiTask | null> {
    const row = await this.taskDelegate.findUnique({ where: { idempotencyKey } })
    return row ? rowToTask(row) : null
  }

  async list(filter: Parameters<IAiTaskStore['list']>[0] = {}): Promise<AiTask[]> {
    const rows = await this.taskDelegate.findMany({
      where: this.listWhere(filter),
      orderBy: { createdAt: 'desc' },
      ...(filter.limit !== undefined ? { take: filter.limit } : {}),
    })
    return rows.map(rowToTask)
  }

  async listByInput(
    input: Readonly<Record<string, string>>,
    filter: Parameters<IAiTaskStore['list']>[0] = {},
  ): Promise<AiTask[]> {
    const fields = Object.entries(input)
    const where = this.listWhere(filter)
    const orderBy = [{ createdAt: 'desc' }, { id: 'desc' }]
    const pageSize = 100
    const limit = filter.limit ?? Infinity
    const result: AiTask[] = []
    let cursor: string | undefined
    // JSON path filtering differs by Prisma provider. Scan inputs in bounded
    // pages and load the potentially large outputs only for matching tasks.
    while (result.length < limit) {
      const page = await this.taskDelegate.findMany({
        where,
        orderBy,
        select: { id: true, input: true },
        take: pageSize,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      })
      const ids = page
        .filter(({ input }) => {
          const data = input as Record<string, unknown> | null
          return fields.every(([field, value]) => data?.[field] === value)
        })
        .slice(0, limit - result.length)
        .map((row) => row.id)
      if (ids.length) {
        const rows = await this.taskDelegate.findMany({ where: { id: { in: ids } }, orderBy })
        result.push(...rows.map(rowToTask))
      }
      if (page.length < pageSize) break
      cursor = page.at(-1)!.id
    }
    return result
  }

  private listWhere(filter: NonNullable<Parameters<IAiTaskStore['list']>[0]>) {
    const where: Record<string, unknown> = {}
    if (filter.kind) where['kind'] = filter.kind
    if (filter.idempotencyKey) where['idempotencyKey'] = filter.idempotencyKey
    if (filter.status) {
      const list = Array.isArray(filter.status) ? filter.status : [filter.status]
      where['status'] = { in: list }
    }
    if (filter.userId) where['userId'] = filter.userId
    if (filter.resourceId) where['resourceId'] = filter.resourceId
    if (filter.createdAfter) where['createdAt'] = { gte: new Date(filter.createdAfter) }
    return where
  }

  async updateStatus(
    id: string,
    patch: {
      status: AiTaskStatus
      progress?: number | null
      output?: Record<string, unknown>
      error?: string
      expectedStatus?: AiTaskStatus[]
    },
  ): Promise<AiTask> {
    const data: Record<string, unknown> = { status: patch.status }
    if (patch.progress !== undefined) data['progress'] = patch.progress
    if (patch.output !== undefined) data['output'] = patch.output
    if (patch.error !== undefined) data['error'] = patch.error
    if (patch.status === 'running') {
      // only set startedAt the first time we transition to running
      const current = await this.taskDelegate.findUnique({ where: { id } })
      if (current && !current.startedAt) data['startedAt'] = new Date()
    }
    if (TERMINAL.includes(patch.status)) {
      data['finishedAt'] = new Date()
    }
    if (patch.expectedStatus) {
      // Atomic guarded write: the WHERE clause makes the update a no-op unless
      // the row is still in an expected status, so a concurrent cancel/finalize
      // is never overwritten. Return the current row either way.
      await this.taskDelegate.updateMany({
        where: { id, status: { in: patch.expectedStatus } },
        data,
      })
      const row = await this.taskDelegate.findUnique({ where: { id } })
      if (!row) throw new Error(`AI task not found: ${id}`)
      return rowToTask(row)
    }
    const row = await this.taskDelegate.update({ where: { id }, data })
    return rowToTask(row)
  }

  async appendEvent(
    taskId: string,
    type: string,
    data: Record<string, unknown>,
  ): Promise<AiTaskEvent> {
    const row = await this.eventDelegate.create({
      data: { id: uuidv7(), taskId, type, data },
    })
    return rowToEvent(row)
  }

  async events(taskId: string, sinceId?: string): Promise<AiTaskEvent[]> {
    const all = await this.eventDelegate.findMany({
      where: { taskId },
      orderBy: { createdAt: 'asc' },
    })
    if (!sinceId) return all.map(rowToEvent)
    const idx = all.findIndex((r) => r.id === sinceId)
    return (idx < 0 ? all : all.slice(idx + 1)).map(rowToEvent)
  }
}
