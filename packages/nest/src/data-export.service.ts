import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  type OnApplicationShutdown,
  type OnModuleInit,
} from '@nestjs/common'
import { InjectQueue } from '@nestjs/bullmq'
import { type Job, type Queue, UnrecoverableError } from 'bullmq'
import {
  exportColumnValue,
  exportCsvCell,
  uuidv7,
  type CurrentAdmin,
  type DataExportInput,
  type DataExportJob,
  type ListActionResponse,
  type ModernAdmin,
} from '@modern-admin/core'
import { resolveTransferPrincipal, type DataTransferRequest } from './data-transfer.types.js'
import {
  assertTransferFilters,
  resolveTransferIdentity,
  transferDigest,
  transferNamespace,
  transferScope,
} from './transfer-access.js'
import type { ModernAdminModuleOptions } from './module.js'
import { MODERN_ADMIN, MODERN_ADMIN_OPTIONS } from './tokens.js'

export const DATA_EXPORT_QUEUE = 'modern-admin-data-export'
const MAX_BYTES = 16 * 1024 * 1024
const MAX_ROWS = 100_000
const PAGE_SIZE = 200
const HISTORY_SIZE = 30

interface ExportData {
  owner: string
  namespace?: string
  tenantId?: string
  resourceId: string
  input: DataExportInput
  scope: string
}
interface ExportResult {
  artifact: string
  expiresAt: number
}
type ExportJob = Job<ExportData, ExportResult | null, string, { loaded: number; total: number }>

@Injectable()
export class DataExportService implements OnModuleInit, OnApplicationShutdown {
  private timer?: ReturnType<typeof setInterval>

  constructor(
    @InjectQueue(DATA_EXPORT_QUEUE) private readonly queue: Queue<ExportJob>,
    @Inject(MODERN_ADMIN) private readonly admin: ModernAdmin,
    @Inject(MODERN_ADMIN_OPTIONS) private readonly options: ModernAdminModuleOptions,
  ) {}

  onModuleInit(): void {
    this.timer = setInterval(() => {
      void this.clean().catch(() => undefined)
    }, 60_000)
    this.timer.unref()
  }

  onApplicationShutdown(): void {
    clearInterval(this.timer)
  }

  private async clean() {
    await Promise.all(
      (['completed', 'failed'] as const).map((state) =>
        this.queue.clean(this.retention * 1000, 100, state),
      ),
    )
  }

  private get settings() {
    const settings = this.options.dataTransfer?.export
    if (!settings) throw new NotFoundException()
    return settings
  }

  private get retention() {
    return Math.max(60, Math.min(7 * 86400, this.settings.retentionSeconds ?? 86400))
  }

  private get redis() {
    return this.queue.getBackend().client
  }

  private key(kind: string, id: string) {
    return `${this.queue.qualifiedName}:transfer:${kind}:${id}`
  }

  principal(request: DataTransferRequest) {
    return resolveTransferPrincipal(this.admin, request)
  }

  async enqueue(resourceId: string, input: DataExportInput, principal: CurrentAdmin) {
    await this.assertAccess(resourceId, input, principal)
    const tenantId = this.admin.tenantContext(principal)?.tenantId
    const current = await this.resolveWorkerIdentity(principal.id, tenantId)
    if (!current || current.id !== principal.id) throw new ForbiddenException()
    await this.assertAccess(resourceId, input, current)
    const scope = await transferScope(this.admin, current)
    if ((await transferScope(this.admin, principal)) !== scope) throw new ForbiddenException()
    const id = uuidv7()
    const redis = await this.redis
    redis.defineCommand('modernAdminRememberExport', {
      numberOfKeys: 1,
      lua: `
        redis.call('LPUSH', KEYS[1], ARGV[1])
        redis.call('LTRIM', KEYS[1], 0, ARGV[2])
        return redis.call('EXPIRE', KEYS[1], ARGV[3])
      `,
    })
    await redis.runCommand('modernAdminRememberExport', [
      this.historyKey(principal, resourceId),
      id,
      HISTORY_SIZE - 1,
      this.retention + 86400,
    ])
    await this.queue.add(
      'export',
      { resourceId, input, scope, owner: principal.id, tenantId, namespace: this.namespace },
      {
        jobId: id,
        attempts: 2,
        backoff: { type: 'exponential', delay: 1000 },
        removeOnComplete: { age: this.retention },
        removeOnFail: { age: this.retention },
      },
    )
    return { id }
  }

  async list(resourceId: string, principal: CurrentAdmin): Promise<{ jobs: DataExportJob[] }> {
    if (!(await this.admin.canAccess(resourceId, 'list', principal))) throw new ForbiddenException()
    const ids = await (
      await this.redis
    ).lrange(this.historyKey(principal, resourceId), 0, HISTORY_SIZE - 1)
    const jobs = await Promise.all(
      ids.map(async (id) => {
        const job = await this.queue.getJob(id)
        if (!job || !this.isOwned(job, resourceId, principal)) return null
        if (job.finishedOn && job.finishedOn + this.retention * 1000 < Date.now()) return null
        return this.summary(job)
      }),
    )
    return { jobs: jobs.filter((job) => job !== null) }
  }

  async cancel(resourceId: string, id: string, principal: CurrentAdmin) {
    const job = await this.owned(resourceId, id, principal)
    const state = await job.getState()
    if (state !== 'completed' && state !== 'failed') {
      await (await this.redis).set(this.key('cancel', id), '1', { EX: this.retention + 86400 })
    }
    return this.summary(job)
  }

  async retry(resourceId: string, id: string, principal: CurrentAdmin) {
    const job = await this.owned(resourceId, id, principal)
    const { status } = await this.summary(job)
    if (status !== 'failed' && status !== 'cancelled') throw new ConflictException()
    return this.enqueue(resourceId, job.data.input, principal)
  }

  async download(resourceId: string, id: string, principal: CurrentAdmin) {
    const job = await this.owned(resourceId, id, principal)
    await this.assertAccess(resourceId, job.data.input, principal)
    if ((await transferScope(this.admin, principal)) !== job.data.scope)
      throw new ForbiddenException()
    await this.workerPrincipal(job.data).catch((error: unknown) => {
      if (error instanceof UnrecoverableError) throw new ForbiddenException()
      throw error
    })
    const result = job.returnvalue
    if (
      (await this.cancelled(id)) ||
      !result ||
      result.expiresAt <= Date.now() ||
      (await job.getState()) !== 'completed'
    )
      throw new NotFoundException()
    const body = await (await this.redis).get(this.key('file', result.artifact))
    if (body === null || (await this.cancelled(id))) throw new NotFoundException()
    return { body, format: job.data.input.format, timestamp: job.timestamp }
  }

  async run(job: ExportJob): Promise<ExportResult | null> {
    if (job.data.namespace !== this.namespace) throw new UnrecoverableError('accessChanged')
    const { resourceId, input } = job.data
    const id = job.id!
    if (Date.now() - job.timestamp > (this.retention + 86400) * 1000) {
      throw new UnrecoverableError('exportFailed')
    }
    const csv = input.format === 'csv'
    const chunks: string[] = [csv ? input.columns.map(exportCsvCell).join(',') : '[']
    let size = Buffer.byteLength(chunks[0]!)
    const seen = new Set<string>()
    let total = 0

    for (let page = 1; ; page++) {
      if (await this.cancelled(id)) return null
      const principal = await this.workerPrincipal(job.data)
      const result = await this.admin.invoke<ListActionResponse>(
        {
          method: 'get',
          params: { resourceId, action: 'list' },
          query: { ...input.query, page, perPage: PAGE_SIZE },
          listBatch: true,
        },
        principal,
      )
      if (page === 1) total = result.meta.total
      if (total > MAX_ROWS) throw new UnrecoverableError('exportTooLarge')
      for (const record of result.records) {
        if (seen.has(record.id)) continue
        const chunk = csv
          ? '\r\n' +
            input.columns
              .map((path) => exportCsvCell(exportColumnValue(record.params, path)))
              .join(',')
          : (seen.size ? ',\n' : '\n') +
            JSON.stringify(
              Object.fromEntries(
                input.columns.map((path) => [path, exportColumnValue(record.params, path) ?? null]),
              ),
            )
        size += Buffer.byteLength(chunk)
        if (size + 2 > MAX_BYTES || seen.size >= MAX_ROWS)
          throw new UnrecoverableError('exportTooLarge')
        seen.add(record.id)
        chunks.push(chunk)
      }
      await job.updateProgress({ loaded: seen.size, total })
      if (!result.records.length || page * result.meta.perPage >= total) break
      if (page >= Math.ceil(MAX_ROWS / PAGE_SIZE)) throw new UnrecoverableError('exportTooLarge')
    }

    if (await this.cancelled(id)) return null
    await this.workerPrincipal(job.data)
    if (!csv) chunks.push('\n]')
    const artifact = uuidv7()
    const expiresAt = Date.now() + this.retention * 1000
    await (
      await this.redis
    ).set(this.key('file', artifact), chunks.join(''), { EX: this.retention })
    return { artifact, expiresAt }
  }

  private async assertAccess(resourceId: string, input: DataExportInput, principal: CurrentAdmin) {
    if (!(await this.admin.canAccess(resourceId, 'list', principal))) throw new ForbiddenException()
    const resource = this.admin.resourceForPrincipal(resourceId, principal)
    const allowed = await this.admin.accessiblePropertyPaths(resource, principal)
    const decorator = resource.decorate()
    const columns = new Set(
      decorator
        .propertiesForView('list')
        .filter((p) => allowed.has(p.path()))
        .map((p) => p.path()),
    )
    if (input.columns.some((path) => !columns.has(path))) throw new ForbiddenException()
    const sort = input.query?.sortBy
    if (sort && (!columns.has(sort) || !decorator.getPropertyByKey(sort)?.isSortable())) {
      throw new ForbiddenException()
    }
    await assertTransferFilters(this.admin, resource, input.query?.filters, principal)
  }

  private async workerPrincipal(data: ExportData) {
    const principal = await this.resolveWorkerIdentity(data.owner, data.tenantId)
    if (
      !principal ||
      principal.id !== data.owner ||
      (await transferScope(this.admin, principal)) !== data.scope
    ) {
      throw new UnrecoverableError('accessChanged')
    }
    try {
      await this.assertAccess(data.resourceId, data.input, principal)
    } catch (error) {
      if (error instanceof ForbiddenException) throw new UnrecoverableError('accessChanged')
      throw error
    }
    return principal
  }

  private async owned(resourceId: string, id: string, principal: CurrentAdmin) {
    const job = await this.queue.getJob(id)
    if (
      !job ||
      !this.isOwned(job, resourceId, principal) ||
      (job.finishedOn && job.finishedOn + this.retention * 1000 < Date.now())
    ) {
      throw new NotFoundException()
    }
    if (!(await this.admin.canAccess(resourceId, 'list', principal))) throw new ForbiddenException()
    return job
  }

  private resolveWorkerIdentity(owner: string, tenantId?: string) {
    return resolveTransferIdentity(this.admin, this.settings.resolveCurrentAdmin, owner, tenantId)
  }

  private isOwned(job: ExportJob, resourceId: string, principal: CurrentAdmin) {
    return (
      job.data.namespace === this.namespace &&
      job.data.owner === principal.id &&
      job.data.resourceId === resourceId &&
      job.data.tenantId === this.admin.tenantContext(principal)?.tenantId
    )
  }

  private get namespace() {
    return transferNamespace(this.admin.options)
  }

  private historyKey(principal: CurrentAdmin, resourceId: string) {
    return this.key(
      'history',
      transferDigest(
        JSON.stringify([
          principal.id,
          this.admin.tenantContext(principal)?.tenantId,
          resourceId,
          ...(this.namespace === undefined ? [] : [this.namespace]),
        ]),
      ),
    )
  }

  private async cancelled(id: string) {
    return (await (await this.redis).get(this.key('cancel', id))) !== null
  }

  private async summary(job: ExportJob): Promise<DataExportJob> {
    const state = await job.getState()
    const cancelled = await this.cancelled(job.id!)
    // Completion can land between reading the job hash and checking its queue state.
    if (state === 'completed' && !job.returnvalue && !cancelled) {
      job = (await this.queue.getJob(job.id!)) ?? job
    }
    const status = cancelled
      ? 'cancelled'
      : state === 'active'
        ? 'running'
        : state === 'completed' && job.returnvalue
          ? 'completed'
          : state === 'failed' || state === 'completed'
            ? 'failed'
            : 'queued'
    const result = job.returnvalue
    const error =
      job.failedReason === 'exportTooLarge' || job.failedReason === 'accessChanged'
        ? job.failedReason
        : 'exportFailed'
    return {
      id: job.id!,
      format: job.data.input.format,
      status,
      createdAt: job.timestamp,
      finishedAt: job.finishedOn,
      attempt: job.attemptsMade,
      expiresAt: result?.expiresAt,
      loaded: job.progress?.loaded ?? 0,
      total: job.progress?.total ?? 0,
      ...(status === 'failed' ? { error } : {}),
    }
  }
}

export type { ExportJob }
