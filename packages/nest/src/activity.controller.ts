import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Inject,
  Optional,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Req,
  ServiceUnavailableException,
  UseGuards,
} from '@nestjs/common'
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger'
import {
  alertRuleInputZ,
  type ActivityJob,
  type ActivityNotification,
  type ActivitySnapshot,
  type AiTask,
  type CurrentAdmin,
  type ModernAdmin,
} from '@modern-admin/core'
import { z } from 'zod'
import { ModernAdminAuthGuard, TenantEndpoint } from './auth.guard.js'
import { AI_ASSISTANT_CHAT_JOB } from './ai-assistant.constants.js'
import { AiAssistantService } from './ai-assistant.service.js'
import { AnalyticsAlertsService } from './analytics-alerts.service.js'
import { BulkEditService } from './bulk-edit.service.js'
import { DataExportService } from './data-export.service.js'
import { type DataTransferRequest } from './data-transfer.types.js'
import { MEDIA_GENERATION_TASK_KIND, MediaGenerationService } from './media-generation.service.js'
import type { ModernAdminModuleOptions } from './module.js'
import { tenantConfigStore } from './tenant-config.js'
import { MODERN_ADMIN, MODERN_ADMIN_OPTIONS } from './tokens.js'

const READ_KEY = 'activity-read:v1'
const JOB_LIMIT = 100
const NOTIFICATION_LIMIT = 100
const MAX_READ_MARKS = 300
const readMarkZ = z.object({ id: z.uuid(), at: z.number().int().nonnegative() })
const readMarksZ = z.array(readMarkZ).max(MAX_READ_MARKS)
const readBodyZ = z.strictObject({ items: z.array(readMarkZ).max(NOTIFICATION_LIMIT) })

const terminal = (job: ActivityJob) =>
  job.status === 'completed' || job.status === 'failed' || job.status === 'cancelled'

@ApiTags('Admin / Activity')
@ApiCookieAuth('session')
@Controller('admin/api/activity')
@UseGuards(ModernAdminAuthGuard)
@TenantEndpoint()
export class ActivityController {
  constructor(
    @Inject(MODERN_ADMIN) private readonly admin: ModernAdmin,
    @Inject(MODERN_ADMIN_OPTIONS) private readonly options: ModernAdminModuleOptions,
    private readonly alerts: AnalyticsAlertsService,
    private readonly media: MediaGenerationService,
    @Optional() private readonly exports?: DataExportService,
    @Optional() private readonly bulk?: BulkEditService,
    @Optional() private readonly assistant?: AiAssistantService,
  ) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  async snapshot(@Req() req: DataTransferRequest): Promise<ActivitySnapshot> {
    const principal = req.currentAdmin
    const sources = await Promise.allSettled([
      this.recentTransfers(principal),
      this.recentAi(principal),
      this.alerts.notifications(principal),
      this.readMarks(principal),
    ])
    const [transfers, ai, alerts, readMarks] = sources
    const allJobs = [
      ...(transfers.status === 'fulfilled' ? transfers.value.jobs : []),
      ...(ai.status === 'fulfilled' ? ai.value : []),
    ]
    const read = new Map(
      (readMarks.status === 'fulfilled' ? readMarks.value : []).map(({ id, at }) => [id, at]),
    )
    const notifications: ActivityNotification[] = [
      ...(alerts.status === 'fulfilled' ? alerts.value : []),
      ...allJobs
        .filter(
          (job) => terminal(job) && (job.status !== 'cancelled' || job.finishedAt !== undefined),
        )
        .map((job) => ({
          id: job.id,
          kind: 'job' as const,
          at: job.finishedAt ?? job.createdAt,
          read: false,
          job,
        })),
    ]
    return {
      jobs: allJobs
        .sort((a, b) => Number(terminal(a)) - Number(terminal(b)) || b.createdAt - a.createdAt)
        .slice(0, JOB_LIMIT),
      notifications: notifications
        .sort((a, b) => b.at - a.at)
        .slice(0, NOTIFICATION_LIMIT)
        .map((item) => ({ ...item, read: read.get(item.id) === item.at })),
      canMarkRead: Boolean(this.options.configStore?.compareAndSet),
      partial:
        sources.some((source) => source.status === 'rejected') ||
        (transfers.status === 'fulfilled' && transfers.value.partial),
    }
  }

  @Post('read')
  @HttpCode(204)
  async markRead(@Body() body: unknown, @Req() req: DataTransferRequest) {
    const parsed = readBodyZ.safeParse(body)
    if (!parsed.success) throw new BadRequestException()
    const principal = req.currentAdmin
    const store = this.store(principal)
    if (!store?.compareAndSet) throw new ServiceUnavailableException()
    for (let attempt = 0; attempt < 5; attempt++) {
      const current = await store.get('user', principal.id, READ_KEY)
      const old = readMarksZ.safeParse(current)
      const read = new Map((old.success ? old.data : []).map(({ id, at }) => [id, at]))
      for (const { id, at } of parsed.data.items) read.set(id, Math.max(at, read.get(id) ?? 0))
      const next = [...read]
        .sort((a, b) => b[1] - a[1])
        .slice(0, MAX_READ_MARKS)
        .map(([id, at]) => ({ id, at }))
      if (await store.compareAndSet('user', principal.id, READ_KEY, current ?? undefined, next))
        return
    }
    throw new ConflictException()
  }

  @Get('alerts')
  @Header('Cache-Control', 'private, no-store')
  listAlerts(@Req() req: DataTransferRequest) {
    return this.alerts.list(req.currentAdmin)
  }

  @Post('alerts')
  createAlert(@Body() body: unknown, @Req() req: DataTransferRequest) {
    return this.saveAlert(body, req.currentAdmin)
  }

  @Put('alerts/:id')
  updateAlert(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: unknown,
    @Req() req: DataTransferRequest,
  ) {
    return this.saveAlert(body, req.currentAdmin, id)
  }

  @Delete('alerts/:id')
  @HttpCode(204)
  async removeAlert(@Param('id', ParseUUIDPipe) id: string, @Req() req: DataTransferRequest) {
    await this.alerts.remove(req.currentAdmin, id)
  }

  private saveAlert(body: unknown, principal: CurrentAdmin, id?: string) {
    const input = alertRuleInputZ.safeParse(body)
    if (!input.success) throw new BadRequestException()
    return this.alerts.save(principal, input.data, id)
  }

  private async recentTransfers(principal: CurrentAdmin) {
    const configured = this.options.dataTransfer?.bulkEdit?.resources ?? {}
    const resources = this.admin.resources.flatMap((resource) => {
      const { id } = resource.decorate()
      return this.exports || (this.bulk && Object.hasOwn(configured, id)) ? [id] : []
    })
    const jobs: ActivityJob[] = []
    let partial = false
    for (let offset = 0; offset < resources.length; offset += 8) {
      const batch = await Promise.allSettled(
        resources.slice(offset, offset + 8).map(async (resourceId) => {
          if (!(await this.admin.canAccess(resourceId, 'list', principal))) return []
          const records = await Promise.allSettled([
            this.exports?.list(resourceId, principal),
            this.bulk && Object.hasOwn(configured, resourceId)
              ? this.bulk.jobs(resourceId, principal)
              : undefined,
          ])
          const [exports, bulk] = records
          partial ||= records.some((source) => source.status === 'rejected')
          return [
            ...(exports.status === 'fulfilled' ? (exports.value?.jobs ?? []) : []).map((job) => ({
              ...job,
              resourceId,
              kind: 'export' as const,
            })),
            ...(bulk.status === 'fulfilled' ? (bulk.value?.jobs ?? []) : []).map((job) => ({
              ...job,
              resourceId,
              kind: 'bulkEdit' as const,
            })),
          ]
        }),
      )
      for (const result of batch) {
        if (result.status === 'fulfilled') jobs.push(...result.value)
        else partial = true
      }
    }
    return { jobs, partial }
  }

  private async recentAi(principal: CurrentAdmin): Promise<ActivityJob[]> {
    const store = this.options.aiTaskStore
    // Existing assistant and media endpoints use user-owned, non-tenant task rows.
    if (!store || this.admin.options.tenancy) return []
    const requests: Array<{ kind: 'assistant' | 'media'; taskKind: string }> = []
    if (this.assistant) requests.push({ kind: 'assistant', taskKind: AI_ASSISTANT_CHAT_JOB })
    if (this.options.mediaGeneration)
      requests.push({ kind: 'media', taskKind: MEDIA_GENERATION_TASK_KIND })
    const result = await Promise.all(
      requests.map(async ({ kind, taskKind }) => {
        const tasks = await store.list({ kind: taskKind, userId: principal.id, limit: 30 })
        const accessible = await Promise.allSettled(
          tasks
            .filter((task) => task.userId === principal.id)
            .map(async (task) => {
              if (
                task.resourceId &&
                !(await this.admin.canAccess(task.resourceId, 'list', principal))
              )
                return null
              if (kind === 'assistant') await this.assistant!.getTask(task.id, principal)
              else await this.media.getTask(task.id, principal)
              return this.toAiJob(kind, task)
            }),
        )
        return accessible.flatMap((task) =>
          task.status === 'fulfilled' && task.value ? [task.value] : [],
        )
      }),
    )
    return result.flat()
  }

  private toAiJob(kind: 'assistant' | 'media', task: AiTask): ActivityJob {
    return {
      kind,
      id: task.id,
      resourceId: task.resourceId,
      recordId: task.recordId,
      status:
        task.status === 'succeeded'
          ? 'completed'
          : task.status === 'pending'
            ? 'queued'
            : task.status,
      progress: task.progress,
      createdAt: Date.parse(task.createdAt),
      finishedAt: task.finishedAt ? Date.parse(task.finishedAt) : undefined,
    }
  }

  private async readMarks(principal: CurrentAdmin) {
    const store = this.store(principal)
    const result = readMarksZ.safeParse(await store?.get('user', principal.id, READ_KEY))
    return result.success ? result.data : []
  }

  private store(principal: CurrentAdmin) {
    const store = this.options.configStore
    return store && tenantConfigStore(store, this.admin, principal)
  }
}
