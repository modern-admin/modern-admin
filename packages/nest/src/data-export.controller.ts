import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  StreamableFile,
  UseGuards,
} from '@nestjs/common'
import { Processor, WorkerHost } from '@nestjs/bullmq'
import { filterMapZ } from '@modern-admin/core'
import { z } from 'zod'
import { ModernAdminAuthGuard, TenantEndpoint } from './auth.guard.js'
import type { DataTransferRequest } from './data-transfer.types.js'
import { DATA_EXPORT_QUEUE, DataExportService, type ExportJob } from './data-export.service.js'

const inputZ = z
  .object({
    format: z.enum(['csv', 'json']),
    columns: z
      .array(z.string().min(1).max(512))
      .min(1)
      .max(100)
      .refine((columns) => new Set(columns).size === columns.length),
    query: z
      .object({
        sortBy: z.string().min(1).max(512).optional(),
        direction: z.enum(['asc', 'desc']).optional(),
        filters: filterMapZ.optional(),
      })
      .optional(),
  })
  .strict()

@Controller('admin/api/data-transfer/:resourceId/exports')
@UseGuards(ModernAdminAuthGuard)
@TenantEndpoint()
export class DataExportController {
  constructor(private readonly service: DataExportService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  async list(@Param('resourceId') resourceId: string, @Req() req: DataTransferRequest) {
    return this.service.list(resourceId, await this.service.principal(req))
  }

  @Post()
  async start(
    @Param('resourceId') resourceId: string,
    @Body() body: unknown,
    @Req() req: DataTransferRequest,
  ) {
    const parsed = inputZ.safeParse(body)
    if (!parsed.success) throw new BadRequestException()
    return this.service.enqueue(resourceId, parsed.data, await this.service.principal(req))
  }

  @Post(':id/cancel')
  async cancel(
    @Param('resourceId') resourceId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: DataTransferRequest,
  ) {
    return this.service.cancel(resourceId, id, await this.service.principal(req))
  }

  @Post(':id/retry')
  async retry(
    @Param('resourceId') resourceId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: DataTransferRequest,
  ) {
    return this.service.retry(resourceId, id, await this.service.principal(req))
  }

  @Get(':id/download')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async download(
    @Param('resourceId') resourceId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: DataTransferRequest,
  ) {
    const { body, format, timestamp } = await this.service.download(
      resourceId,
      id,
      await this.service.principal(req),
    )
    const stamp = new Date(timestamp)
      .toISOString()
      .slice(0, 19)
      .replace(/[-:]/g, '')
      .replace('T', '-')
    const name = `${resourceId.replace(/[^\w-]/g, '_')}-${stamp}.${format}`
    return new StreamableFile(Buffer.from(body), {
      type: format === 'csv' ? 'text/csv; charset=utf-8' : 'application/json; charset=utf-8',
      disposition: `attachment; filename="${name}"`,
    })
  }
}

@Processor(DATA_EXPORT_QUEUE)
export class DataExportProcessor extends WorkerHost {
  constructor(private readonly service: DataExportService) {
    super()
  }

  async process(job: ExportJob): Promise<unknown> {
    return this.service.run(job)
  }
}
