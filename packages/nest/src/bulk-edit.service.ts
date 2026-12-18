import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  type OnApplicationShutdown,
  type OnModuleInit,
} from '@nestjs/common'
import { InjectQueue } from '@nestjs/bullmq'
import { UnrecoverableError, type Job, type Queue } from 'bullmq'
import {
  BulkEditConflictError,
  ForbiddenError,
  RecordNotFoundError,
  ValidationError,
  buildPropertySchema,
  editAction,
  evaluateShowWhen,
  stableStringify,
  uuidv7,
  type ActionRequest,
  type BulkEditInput,
  type BulkEditJob,
  type BulkEditOutcome,
  type BulkEditPreview,
  type BulkEditValue,
  type CurrentAdmin,
  type ListActionResponse,
  type ModernAdmin,
  type PropertyJSON,
  type RecordActionResponse,
} from '@modern-admin/core'
import type { ModernAdminModuleOptions } from './module.js'
import { MODERN_ADMIN, MODERN_ADMIN_OPTIONS } from './tokens.js'
import {
  assertTransferFilters,
  resolveTransferIdentity,
  transferDigest,
  transferNamespace,
  transferScope,
} from './transfer-access.js'

export const BULK_EDIT_QUEUE = 'modern-admin-bulk-edit'
export const BULK_EDIT_LIMIT = 5000
const PAGE_SIZE = 200
const PREVIEW_TTL = 900
const RETENTION = 86400
const HISTORY_SIZE = 30
const supportedTypes = new Set([
  'string',
  'textarea',
  'richtext',
  'markdown',
  'email',
  'phone',
  'url',
  'uuid',
  'color',
  'enum',
  'boolean',
  'integer',
  'number',
  'float',
  'currency',
  'money',
  'date',
  'datetime',
  'datetime-local',
  'reference',
])

interface Target {
  id: string
  fingerprint: string
}

interface Plan {
  owner: string
  namespace?: string
  tenantId?: string
  scope: string
  resourceId: string
  changes: Record<string, BulkEditValue>
  targets: Target[]
}

interface Progress {
  processed: number
  updated: number
  conflicts: number
  errors: number
}
export type BulkJob = Job<Plan, null, string, Progress>

const scalar = (value: unknown): BulkEditValue => {
  if (value == null) return null
  if (value instanceof Date) return value.toISOString()
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean')
    return value
  return String(value)
}

@Injectable()
export class BulkEditService implements OnModuleInit, OnApplicationShutdown {
  private timer?: ReturnType<typeof setInterval>

  constructor(
    @InjectQueue(BULK_EDIT_QUEUE) private readonly queue: Queue<BulkJob>,
    @Inject(MODERN_ADMIN) private readonly admin: ModernAdmin,
    @Inject(MODERN_ADMIN_OPTIONS) private readonly options: ModernAdminModuleOptions,
  ) {}

  onModuleInit(): void {
    this.timer = setInterval(() => {
      void Promise.all(
        (['completed', 'failed'] as const).map((state) =>
          this.queue.clean(RETENTION * 1000, 100, state),
        ),
      ).catch(() => undefined)
    }, 60_000)
    this.timer.unref()
  }

  onApplicationShutdown(): void {
    clearInterval(this.timer)
  }

  private connection?: ReturnType<BulkEditService['connect']>

  private get redis() {
    this.connection ??= this.connect().catch((error: unknown) => {
      this.connection = undefined
      throw error
    })
    return this.connection
  }

  private async connect() {
    // The row claim checks the current worker lock and the cancel flag in the same Redis operation.
    // Once claimed, an interruption leaves the outcome unknown and the row is never replayed.
    const redis = await this.queue.getBackend().client
    redis.defineCommand('modernAdminClaimBulkRow', {
      numberOfKeys: 3,
      lua: `
        if redis.call('GET', KEYS[1]) ~= ARGV[1] then return -1 end
        if redis.call('GET', KEYS[2]) == ARGV[2] then return -2 end
        local claimed = redis.call('HSETNX', KEYS[3], ARGV[3], 'unknown')
        redis.call('EXPIRE', KEYS[3], ARGV[4])
        return claimed
      `,
    })
    redis.defineCommand('modernAdminRememberBulkJob', {
      numberOfKeys: 1,
      lua: `
        redis.call('LREM', KEYS[1], 0, ARGV[1])
        redis.call('LPUSH', KEYS[1], ARGV[1])
        redis.call('LTRIM', KEYS[1], 0, ARGV[2])
        return redis.call('EXPIRE', KEYS[1], ARGV[3])
      `,
    })
    return redis
  }

  private key(kind: string, id: string) {
    return this.queue.toKey(`bulk:${kind}:${id}`)
  }

  async fields(resourceId: string, principal: CurrentAdmin) {
    const { properties, resource } = await this.access(resourceId, principal)
    return {
      fields: properties.map((property) => property.path),
      guard: resource.decorate().getAction('edit')?.merged.guard,
    }
  }

  async preview(
    resourceId: string,
    input: BulkEditInput,
    principal: CurrentAdmin,
  ): Promise<BulkEditPreview> {
    const { resource, properties } = await this.access(resourceId, principal)
    await assertTransferFilters(this.admin, resource, input.filters, principal)
    const changes = this.validateChanges(input.changes, properties)
    const fields = Object.keys(changes)
    const explicit = input.selection.mode === 'selected'
    const ids = new Set(
      input.selection.mode === 'selected' ? input.selection.ids : input.selection.excludeIds,
    )
    const listIds = explicit ? [...ids] : undefined
    const samples: BulkEditPreview['samples'] = []
    const targets: Target[] = []
    const seen = new Set<string>()
    let matched = 0

    for (let page = 1; page <= Math.ceil(BULK_EDIT_LIMIT / PAGE_SIZE); page++) {
      const result = await this.admin.invoke<ListActionResponse>(
        {
          method: 'get',
          params: { resourceId, action: 'list' },
          query: { filters: input.filters, page, perPage: PAGE_SIZE },
          listBatch: true,
          listIds,
        },
        principal,
      )
      if (result.meta.total > BULK_EDIT_LIMIT) {
        throw new BadRequestException({ code: 'bulkEdit:limit', limit: BULK_EDIT_LIMIT })
      }
      for (const record of result.records) {
        if (!record.id || seen.has(record.id)) continue
        seen.add(record.id)
        if (ids.has(record.id) !== explicit) continue
        matched++
        if (
          !record.recordActions?.includes('edit') ||
          !this.fieldsVisible(changes, properties, record.params)
        )
          continue
        const differences = fields.map((field) => ({
          field,
          before: scalar(record.params[field]),
          after: changes[field]!,
        }))
        if (differences.every(({ before, after }) => before === after)) continue
        targets.push({ id: record.id, fingerprint: this.fingerprint(fields, record.params) })
        if (samples.length < 5)
          samples.push({ id: record.id, title: record.title, changes: differences })
      }
      if (
        !result.records.length ||
        page * result.meta.perPage >= result.meta.total ||
        (explicit && [...ids].every((id) => seen.has(id)))
      )
        break
      if (page * PAGE_SIZE === BULK_EDIT_LIMIT) {
        throw new BadRequestException({ code: 'bulkEdit:limit', limit: BULK_EDIT_LIMIT })
      }
    }

    const id = uuidv7()
    const plan: Plan = {
      owner: principal.id,
      namespace: this.namespace,
      tenantId: this.admin.tenantContext(principal)?.tenantId,
      scope: await transferScope(this.admin, principal),
      resourceId,
      changes,
      targets,
    }
    await (await this.redis).set(this.key('plan', id), JSON.stringify(plan), { EX: PREVIEW_TTL })
    return {
      id,
      matched,
      skipped: matched - targets.length,
      total: targets.length,
      samples,
      expiresAt: Date.now() + PREVIEW_TTL * 1000,
    }
  }

  async start(resourceId: string, id: string, principal: CurrentAdmin) {
    const existing = await this.queue.getJob(id)
    if (existing) {
      await this.assertOwned(existing.data, resourceId, principal)
      return { id }
    }
    const raw = await (await this.redis).get(this.key('plan', id))
    if (raw === null) throw new NotFoundException()
    const plan = JSON.parse(raw) as Plan
    await this.assertOwned(plan, resourceId, principal)
    if (!plan.targets.length) throw new BadRequestException()
    await this.confirmWorkerAccess(plan)
    await (
      await this.redis
    ).runCommand('modernAdminRememberBulkJob', [
      this.historyKey(resourceId, principal),
      id,
      HISTORY_SIZE - 1,
      RETENTION * 2,
    ])
    await this.queue.add('edit', plan, {
      jobId: id,
      attempts: 1,
      removeOnComplete: { age: RETENTION },
      removeOnFail: { age: RETENTION },
    })
    return { id }
  }

  async jobs(resourceId: string, principal: CurrentAdmin): Promise<{ jobs: BulkEditJob[] }> {
    if (!(await this.admin.canAccess(resourceId, 'list', principal))) throw new ForbiddenException()
    const ids = await (
      await this.redis
    ).lrange(this.historyKey(resourceId, principal), 0, HISTORY_SIZE - 1)
    const jobs = await Promise.all(
      ids.map(async (id) => {
        const job = await this.queue.getJob(id)
        return job && this.owned(job.data, resourceId, principal) && !this.expired(job)
          ? this.summary(job)
          : null
      }),
    )
    return { jobs: jobs.filter((job) => job !== null) }
  }

  async cancel(resourceId: string, id: string, principal: CurrentAdmin) {
    const job = await this.getOwnedJob(resourceId, id, principal)
    const state = await job.getState()
    if (state !== 'completed' && state !== 'failed') {
      await (
        await this.redis
      ).set(this.key('cancel', id), String(job.attemptsMade), { EX: RETENTION * 2 })
    }
    return this.summary(job)
  }

  async retry(resourceId: string, id: string, principal: CurrentAdmin) {
    const job = await this.getOwnedJob(resourceId, id, principal)
    if ((await job.getState()) !== 'failed') throw new ConflictException()
    await this.confirmWorkerAccess(job.data)
    await job.retry('failed', { resetAttemptsMade: false, resetAttemptsStarted: true })
    return { id }
  }

  async report(resourceId: string, id: string, principal: CurrentAdmin) {
    const job = await this.getOwnedJob(resourceId, id, principal)
    const rows = await (await this.redis).hgetall(this.key('rows', id))
    return {
      rows: job.data.targets.map((target) => ({
        id: target.id,
        outcome: (Object.hasOwn(rows, target.id) ? rows[target.id] : 'pending') as BulkEditOutcome,
      })),
    }
  }

  async run(job: BulkJob, token?: string): Promise<null> {
    if (job.data.namespace !== this.namespace) throw new UnrecoverableError('accessChanged')
    if (!token || !job.id) throw new UnrecoverableError('missingLock')
    if (job.timestamp + RETENTION * 1000 < Date.now()) throw new UnrecoverableError('expired')
    const id = job.id
    const redis = await this.redis
    const keys = [this.queue.toKey(`${id}:lock`), this.key('cancel', id), this.key('rows', id)]
    const previous = await redis.hgetall(keys[2]!)
    const progress: Progress = { processed: 0, updated: 0, conflicts: 0, errors: 0 }
    for (const outcome of Object.values(previous)) this.count(progress, outcome)
    const fields = Object.keys(job.data.changes)
    for (let offset = 0; offset < job.data.targets.length; offset += 25) {
      const { principal, resource, properties } = await this.workerAccess(job.data)
      for (const target of job.data.targets.slice(offset, offset + 25)) {
        const claim = await redis.runCommand('modernAdminClaimBulkRow', [
          ...keys,
          token,
          job.attemptsMade,
          target.id,
          RETENTION * 2,
        ])
        if (claim === -2) throw new UnrecoverableError('cancelled')
        if (claim === -1) throw new UnrecoverableError('missingLock')
        if (claim === 0) continue
        let outcome: BulkEditOutcome = 'unknown'
        try {
          const record = await resource.findOne(target.id)
          if (!record || !this.fieldsVisible(job.data.changes, properties, record.params)) {
            outcome = 'unavailable'
          } else if (target.fingerprint !== this.fingerprint(fields, record.params)) {
            outcome = 'conflict'
          } else {
            const request: ActionRequest = {
              method: 'patch',
              params: { resourceId: job.data.resourceId, action: 'edit', recordId: target.id },
              payload: { ...job.data.changes },
              expectedValues: Object.fromEntries(
                fields.map((field) => [field, record.params[field] ?? null]),
              ),
              meta: { source: 'bulk-edit', jobId: id },
            }
            const result = await this.admin.invoke<RecordActionResponse>(request, principal)
            outcome =
              result.record &&
              !result.record.baseError &&
              !Object.keys(result.record.errors).length &&
              result.notice?.type !== 'error'
                ? 'updated'
                : 'unknown'
          }
        } catch (error) {
          if (error instanceof BulkEditConflictError) outcome = 'conflict'
          if (error instanceof ForbiddenError || error instanceof RecordNotFoundError)
            outcome = 'unavailable'
          if (error instanceof ValidationError) outcome = 'invalid'
        }
        await redis.hset(keys[2]!, { [target.id]: outcome })
        this.count(progress, outcome)
      }
      await job.updateProgress(progress)
    }
    return null
  }

  private async access(resourceId: string, principal: CurrentAdmin) {
    const configured = this.options.dataTransfer?.bulkEdit?.resources ?? {}
    const fields = Object.hasOwn(configured, resourceId) ? configured[resourceId] : undefined
    if (!fields || !(await this.admin.canAccess(resourceId, 'list', principal)))
      throw new ForbiddenException()
    const resource = this.admin.resourceForPrincipal(resourceId, principal)
    const decorator = resource.decorate()
    const tenancy = decorator.options.tenancy
    if (
      !resource.updateIf ||
      tenancy?.mode === 'sharedReadOnly' ||
      decorator.getAction('edit')?.merged.handler !== editAction.handler ||
      decorator.getAction('edit')?.merged.isAccessible === false
    )
      throw new ForbiddenException()
    const policy = await this.admin.toJSON(principal)
    if (
      !policy.resources
        .find((entry) => entry.id === resourceId)
        ?.actions.some((action) => action.name === 'edit')
    ) {
      throw new ForbiddenException()
    }
    const readable = await this.admin.accessiblePropertyPaths(resource, principal)
    const properties = decorator
      .propertiesForView('edit')
      .filter((property) => {
        const path = property.path()
        return (
          fields.includes(path) &&
          readable.has(path) &&
          resource.property(path)?.isStored() &&
          !property.isId() &&
          !property.isArray() &&
          !property.isDisabled() &&
          supportedTypes.has(property.type()) &&
          (tenancy?.mode !== 'tenant' || tenancy.field !== path)
        )
      })
      .map((property) => property.toJSON())
    if (!properties.length) throw new ForbiddenException()
    return { resource, properties }
  }

  private validateChanges(changes: BulkEditInput['changes'], properties: PropertyJSON[]) {
    const entries = Object.entries(changes).map(([field, value]) => {
      const property = properties.find((candidate) => candidate.path === field)
      if (!property) throw new ForbiddenException()
      if (value === null && !property.isRequired) return [field, null] as const
      const result = buildPropertySchema(property, (key) => key).safeParse(value)
      if (
        !result.success ||
        (value === null && property.isRequired) ||
        (property.type === 'boolean' && typeof value !== 'boolean')
      ) {
        throw new BadRequestException({ code: 'bulkEdit:invalidValue', field })
      }
      return [field, scalar(result.data)] as const
    })
    return Object.fromEntries(entries)
  }

  private fieldsVisible(
    changes: Plan['changes'],
    properties: PropertyJSON[],
    params: Record<string, unknown>,
  ) {
    const snapshot = { ...params, ...changes }
    return Object.keys(changes).every((field) => {
      const property = properties.find((candidate) => candidate.path === field)
      return property && evaluateShowWhen(property.showWhen, snapshot)
    })
  }

  private fingerprint(fields: string[], params: Record<string, unknown>) {
    return transferDigest(stableStringify(fields.map((field) => scalar(params[field]))))
  }

  private async workerAccess(plan: Plan) {
    const settings = this.options.dataTransfer
    const resolve = settings?.bulkEdit?.resolveCurrentAdmin ?? settings?.export?.resolveCurrentAdmin
    if (!resolve) throw new UnrecoverableError('accessChanged')
    const principal = await resolveTransferIdentity(this.admin, resolve, plan.owner, plan.tenantId)
    if (!principal || (await transferScope(this.admin, principal)) !== plan.scope) {
      throw new UnrecoverableError('accessChanged')
    }
    try {
      const access = await this.access(plan.resourceId, principal)
      this.validateChanges(plan.changes, access.properties)
      return { principal, ...access }
    } catch (error) {
      if (error instanceof ForbiddenException || error instanceof BadRequestException) {
        throw new UnrecoverableError('accessChanged')
      }
      throw error
    }
  }

  private async confirmWorkerAccess(plan: Plan) {
    try {
      await this.workerAccess(plan)
    } catch (error) {
      if (error instanceof UnrecoverableError) throw new ForbiddenException()
      throw error
    }
  }

  private count(progress: Progress, outcome: string) {
    progress.processed++
    if (outcome === 'updated') progress.updated++
    else if (outcome === 'conflict') progress.conflicts++
    else progress.errors++
  }

  private expired(job: BulkJob) {
    return job.timestamp + RETENTION * 1000 < Date.now()
  }

  private owned(plan: Plan, resourceId: string, principal: CurrentAdmin) {
    return (
      plan.namespace === this.namespace &&
      plan.owner === principal.id &&
      plan.resourceId === resourceId &&
      plan.tenantId === this.admin.tenantContext(principal)?.tenantId
    )
  }

  private get namespace() {
    return transferNamespace(this.admin.options)
  }

  private async assertOwned(plan: Plan, resourceId: string, principal: CurrentAdmin) {
    if (!this.owned(plan, resourceId, principal)) throw new NotFoundException()
    if ((await transferScope(this.admin, principal)) !== plan.scope) throw new ForbiddenException()
    await this.access(resourceId, principal)
  }

  private async getOwnedJob(resourceId: string, id: string, principal: CurrentAdmin) {
    const job = await this.queue.getJob(id)
    if (!job || this.expired(job)) throw new NotFoundException()
    await this.assertOwned(job.data, resourceId, principal)
    return job
  }

  private historyKey(resourceId: string, principal: CurrentAdmin) {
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

  private async summary(job: BulkJob): Promise<BulkEditJob> {
    const state = await job.getState()
    const cancelled =
      (await (await this.redis).get(this.key('cancel', job.id!))) === String(job.attemptsMade)
    const status =
      state === 'completed'
        ? 'completed'
        : state === 'failed'
          ? job.failedReason === 'cancelled'
            ? 'cancelled'
            : 'failed'
          : cancelled
            ? 'cancelling'
            : state === 'active'
              ? 'running'
              : 'queued'
    let progress = job.progress
    if (state === 'failed' || state === 'completed') {
      progress = { processed: 0, updated: 0, conflicts: 0, errors: 0 }
      for (const outcome of Object.values(
        await (await this.redis).hgetall(this.key('rows', job.id!)),
      )) {
        this.count(progress, outcome)
      }
    }
    return {
      id: job.id!,
      status,
      createdAt: job.timestamp,
      finishedAt: job.finishedOn,
      attempt: job.attemptsMade,
      ...(status === 'failed'
        ? {
            error:
              job.failedReason === 'accessChanged' ||
              job.failedReason === 'expired' ||
              job.failedReason === 'missingLock'
                ? job.failedReason
                : 'bulkFailed',
          }
        : {}),
      total: job.data.targets.length,
      processed: progress?.processed ?? 0,
      updated: progress?.updated ?? 0,
      conflicts: progress?.conflicts ?? 0,
      errors: progress?.errors ?? 0,
    }
  }
}
