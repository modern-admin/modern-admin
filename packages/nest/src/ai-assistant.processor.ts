import { HttpException, Logger } from '@nestjs/common'
import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq'
import { UnrecoverableError, type Job } from 'bullmq'
import { AI_ASSISTANT_CHAT_JOB, AI_ASSISTANT_QUEUE } from './ai-assistant.constants.js'
import type { AiAssistantChatJobData } from './ai-assistant.types.js'
import { AiAssistantService } from './ai-assistant.service.js'

@Processor(AI_ASSISTANT_QUEUE)
export class AiAssistantProcessor extends WorkerHost {
  private readonly logger = new Logger(AiAssistantProcessor.name)

  constructor(private readonly aiAssistantService: AiAssistantService) {
    super()
  }

  async process(job: Job<AiAssistantChatJobData>): Promise<unknown> {
    if (job.name !== AI_ASSISTANT_CHAT_JOB) {
      throw new Error(`Unsupported AI assistant job: ${job.name}`)
    }
    if (job.stalledCounter > 0 && (await this.aiAssistantService.failStalledChatJob(job.data))) {
      throw new UnrecoverableError('Previous assistant worker lost its lock')
    }
    const willRetry = job.attemptsMade + 1 < (job.opts.attempts ?? 1)
    return this.aiAssistantService.runChatJob(job.data, willRetry)
  }

  @OnWorkerEvent('completed')
  onCompleted(job: Job): void {
    this.logger.debug(`AI assistant job ${job.id} completed`)
  }

  @OnWorkerEvent('failed')
  async onFailed(job: Job<AiAssistantChatJobData> | undefined, error: Error): Promise<void> {
    // Log structured diagnostics without including provider response bodies,
    // messages, or stacks, which can contain credentials and user data.
    const cause = error.cause as { statusCode?: unknown; code?: unknown } | undefined
    const status =
      error instanceof HttpException
        ? error.getStatus()
        : ((error as { statusCode?: unknown }).statusCode ?? cause?.statusCode)
    const reason =
      typeof status === 'number' && Number.isInteger(status) && status >= 100 && status <= 599
        ? `HTTP ${status}`
        : error instanceof UnrecoverableError && job?.stalledCounter
          ? 'worker stalled'
          : error.name === 'TimeoutError' || cause?.code === 'ETIMEDOUT'
            ? 'timeout'
            : 'unexpected error'
    this.logger.error(`AI assistant job ${job?.id ?? 'unknown'} failed (${reason})`)
    // A job that exceeded the stall limit can fail before process() runs.
    if (job?.name === AI_ASSISTANT_CHAT_JOB && job.stalledCounter > 0 && job.deferredFailure) {
      try {
        await this.aiAssistantService.failStalledChatJob(job.data, true)
      } catch {
        this.logger.error(`Could not record stalled assistant job ${job.id}`)
      }
    }
  }
}
