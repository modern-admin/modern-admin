import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common'
import { Processor, WorkerHost } from '@nestjs/bullmq'
import { filterMapZ, type ModernAdmin } from '@modern-admin/core'
import { z } from 'zod'
import { ModernAdminAuthGuard, TenantEndpoint } from './auth.guard.js'
import {
  BULK_EDIT_LIMIT,
  BULK_EDIT_QUEUE,
  BulkEditService,
  type BulkJob,
} from './bulk-edit.service.js'
import { resolveTransferPrincipal, type DataTransferRequest } from './data-transfer.types.js'
import { MODERN_ADMIN } from './tokens.js'

const idsZ = z.array(z.string().min(1).max(512)).max(BULK_EDIT_LIMIT)
const inputZ = z
  .object({
    selection: z.discriminatedUnion('mode', [
      z.object({ mode: z.literal('all'), excludeIds: idsZ }),
      z.object({ mode: z.literal('selected'), ids: idsZ.min(1) }),
    ]),
    filters: filterMapZ.optional(),
    changes: z
      .record(
        z.string().min(1).max(512),
        z.union([z.string().max(16384), z.number().finite(), z.boolean(), z.null()]),
      )
      .refine((value) => Object.keys(value).length > 0 && Object.keys(value).length <= 25),
  })
  .strict()

@Controller('admin/api/data-transfer/:resourceId/bulk-edit')
@UseGuards(ModernAdminAuthGuard)
@TenantEndpoint()
export class BulkEditController {
  constructor(
    private readonly service: BulkEditService,
    @Inject(MODERN_ADMIN) private readonly admin: ModernAdmin,
  ) {}

  @Get('fields')
  @Header('Cache-Control', 'private, no-store')
  async fields(@Param('resourceId') id: string, @Req() req: DataTransferRequest) {
    return this.service.fields(id, await resolveTransferPrincipal(this.admin, req))
  }

  @Post('preview')
  async preview(
    @Param('resourceId') id: string,
    @Body() input: unknown,
    @Req() req: DataTransferRequest,
  ) {
    const parsed = inputZ.safeParse(input)
    if (!parsed.success) throw new BadRequestException()
    return this.service.preview(id, parsed.data, await resolveTransferPrincipal(this.admin, req))
  }

  @Get('jobs')
  @Header('Cache-Control', 'private, no-store')
  async jobs(@Param('resourceId') id: string, @Req() req: DataTransferRequest) {
    return this.service.jobs(id, await resolveTransferPrincipal(this.admin, req))
  }

  @Post('jobs/:id')
  async start(
    @Param('resourceId') resource: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: DataTransferRequest,
  ) {
    return this.service.start(resource, id, await resolveTransferPrincipal(this.admin, req))
  }

  @Post('jobs/:id/cancel')
  async cancel(
    @Param('resourceId') resource: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: DataTransferRequest,
  ) {
    return this.service.cancel(resource, id, await resolveTransferPrincipal(this.admin, req))
  }

  @Post('jobs/:id/retry')
  async retry(
    @Param('resourceId') resource: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: DataTransferRequest,
  ) {
    return this.service.retry(resource, id, await resolveTransferPrincipal(this.admin, req))
  }

  @Get('jobs/:id/report')
  @Header('Cache-Control', 'private, no-store')
  async report(
    @Param('resourceId') resource: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: DataTransferRequest,
  ) {
    return this.service.report(resource, id, await resolveTransferPrincipal(this.admin, req))
  }
}

@Processor(BULK_EDIT_QUEUE)
export class BulkEditProcessor extends WorkerHost {
  constructor(private readonly service: BulkEditService) {
    super()
  }

  process(job: BulkJob, token?: string) {
    return this.service.run(job, token)
  }
}
